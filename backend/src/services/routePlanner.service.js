import pool from '../config/db.js';
import { RUNNING_TRAIN_STATUSES } from '../config/constants.js';
import { pricePerSeat } from '../config/pricing.js';
import {
    MIN_TRANSFER_MINUTES,
    MAX_WAIT_MINUTES,
    MAX_TRANSFERS,
    MAX_TRACE_STEPS,
    DEFAULT_PRIORITY,
    VALID_PRIORITIES,
    PRIORITY_WEIGHTS,
} from '../config/routePlanner.config.js';
import { getBatchExpectedDelays } from './aiDelay.service.js';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * TRACE FORMAT (consumed by the Frontend SVG Algorithm Replay)
 * ─────────────────────────────────────────────────────────────────────────────
 * Returned ONLY for the selected/primary priority, capped at MAX_TRACE_STEPS (300).
 *
 * Each entry in `trace.steps` has `step` (1-based integer) and `type`:
 *
 * 1) 'visit' — emitted when Dijkstra pops a node from the priority queue:
 *    {
 *      step: number,
 *      type: 'visit',
 *      nodeId: string,
 *      stationId: number,
 *      stationName: string,
 *      city: string,
 *      time: string | null,        // ISO timestamp of the event at this station
 *      cost: number,               // cumulative weighted cost
 *      totalTime: number,          // cumulative ride + wait minutes
 *      totalPrice: number,         // cumulative EGP
 *      totalDelay: number,         // cumulative expected delay minutes
 *      transfers: number           // transfers taken so far
 *    }
 *
 * 2) 'relax' — emitted when an edge improves the best-known cost to a neighbor:
 *    {
 *      step: number,
 *      type: 'relax',
 *      fromStationId: number,
 *      fromCity: string,
 *      toStationId: number,
 *      toCity: string,
 *      journeyId: number | null,   // null on transfer/wait edges
 *      kind: 'ride' | 'transfer',
 *      waitMinutes: number,
 *      edgeCost: number,
 *      newCost: number
 *    }
 *
 * 3) 'path' — emitted at the end for each edge on the winning route (in order):
 *    {
 *      step: number,
 *      type: 'path',
 *      fromStationId: number,
 *      fromCity: string,
 *      toStationId: number,
 *      toCity: string,
 *      journeyId: number | null,
 *      kind: 'ride' | 'transfer',
 *      waitMinutes: number,
 *      cost: number
 *    }
 * ─────────────────────────────────────────────────────────────────────────────
 */

/** Binary min-heap priority queue ordered by `item.cost`. */
export class MinHeap {
    constructor() {
        this._heap = [];
    }

    get size() {
        return this._heap.length;
    }

    isEmpty() {
        return this._heap.length === 0;
    }

    push(item) {
        this._heap.push(item);
        this._siftUp(this._heap.length - 1);
    }

    pop() {
        if (this._heap.length === 0) return undefined;
        const top = this._heap[0];
        const last = this._heap.pop();
        if (this._heap.length > 0) {
            this._heap[0] = last;
            this._siftDown(0);
        }
        return top;
    }

    _siftUp(idx) {
        while (idx > 0) {
            const parent = (idx - 1) >> 1;
            if (this._heap[parent].cost <= this._heap[idx].cost) break;
            [this._heap[parent], this._heap[idx]] = [this._heap[idx], this._heap[parent]];
            idx = parent;
        }
    }

    _siftDown(idx) {
        const len = this._heap.length;
        while (true) {
            let smallest = idx;
            const left = idx * 2 + 1;
            const right = idx * 2 + 2;
            if (left < len && this._heap[left].cost < this._heap[smallest].cost) smallest = left;
            if (right < len && this._heap[right].cost < this._heap[smallest].cost) smallest = right;
            if (smallest === idx) break;
            [this._heap[smallest], this._heap[idx]] = [this._heap[idx], this._heap[smallest]];
            idx = smallest;
        }
    }
}

function createHttpError(statusCode, message, code = 'ROUTE_PLANNER_ERROR') {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
}

const pad2 = (n) => String(n).padStart(2, '0');

function toDateKey(dateVal) {
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatDurationText(totalMinutes) {
    const m = Math.round(totalMinutes);
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h === 0) return `${rem} min`;
    if (rem === 0) return `${h}h`;
    return `${h}h ${rem}m`;
}

export function resolveStation(stations, input) {
    if (input === undefined || input === null || String(input).trim() === '') {
        return null;
    }
    const raw = String(input).trim();
    const numericId = Number(raw);
    if (Number.isInteger(numericId) && numericId > 0) {
        const byId = stations.find((s) => Number(s.station_id) === numericId);
        if (byId) return byId;
    }
    const lower = raw.toLowerCase();
    return (
        stations.find((s) => s.city?.toLowerCase() === lower) ||
        stations.find((s) => s.station_name?.toLowerCase() === lower) ||
        stations.find(
            (s) =>
                s.station_name?.toLowerCase().includes(lower) ||
                s.city?.toLowerCase().includes(lower)
        ) ||
        null
    );
}

/**
 * Load all stations and bookable future scheduled journeys (running trains + seats > 0).
 */
export async function loadNetworkFromDb({
    queryFn = (...args) => pool.query(...args),
    referenceTime = new Date(),
} = {}) {
    const [stations] = await queryFn(`
        SELECT station_id, station_name, city, state, latitude, longitude
        FROM station
        ORDER BY station_id
    `);

    const [journeys] = await queryFn(
        `SELECT
            j.journey_id,
            j.train_id,
            j.route_id,
            j.departure_date_time,
            j.arrival_date_time,
            j.status,
            t.train_number,
            t.type AS train_type,
            t.status AS train_status,
            r.route_name,
            r.origin_station_id,
            r.destination_station_id,
            r.distance_km,
            s1.station_name AS origin_station_name,
            s1.city AS origin_city,
            s2.station_name AS destination_station_name,
            s2.city AS destination_city,
            (
                SELECT COUNT(*)
                FROM carriage c
                JOIN seat st ON st.carriage_id = c.carriage_id
                LEFT JOIN ticket tk
                    ON tk.seat_id = st.seat_id
                   AND tk.journey_id = j.journey_id
                   AND tk.status <> 'cancelled'
                WHERE c.train_id = j.train_id
                  AND tk.ticket_id IS NULL
            ) AS available_seats
        FROM journey_instance j
        JOIN train t ON t.train_id = j.train_id
        JOIN route r ON r.route_id = j.route_id
        JOIN station s1 ON s1.station_id = r.origin_station_id
        JOIN station s2 ON s2.station_id = r.destination_station_id
        WHERE j.status = 'scheduled'
          AND t.status IN (?)
          AND j.departure_date_time > ?
        HAVING available_seats > 0
        ORDER BY j.departure_date_time ASC`,
        [RUNNING_TRAIN_STATUSES, referenceTime]
    );

    return { stations, journeys };
}

/**
 * Build a Time-Expanded Graph over candidate scheduled journeys.
 * Nodes represent (station, event time) for each departure and arrival, ensuring
 * transfer edges only connect arrivals to later departures that satisfy
 * MIN_TRANSFER_MINUTES <= wait <= MAX_WAIT_MINUTES.
 */
export function buildTimeExpandedGraph({
    journeys,
    delaysByJourneyId,
    originStationId,
    date = null,
    minTransferMinutes = MIN_TRANSFER_MINUTES,
    maxWaitMinutes = MAX_WAIT_MINUTES,
}) {
    const nodes = new Map();
    const adj = new Map();

    const addNode = (node) => {
        nodes.set(node.nodeId, node);
        if (!adj.has(node.nodeId)) adj.set(node.nodeId, []);
    };
    const addEdge = (fromId, edge) => {
        if (!adj.has(fromId)) adj.set(fromId, []);
        adj.get(fromId).push(edge);
    };

    addNode({
        nodeId: 'START',
        stationId: originStationId,
        stationName: 'Origin',
        city: '',
        timeMs: null,
        timeIso: null,
    });

    const parsed = journeys.map((j) => {
        const depDate = new Date(j.departure_date_time);
        const arrDate = new Date(j.arrival_date_time);
        const depMs = depDate.getTime();
        const arrMs = arrDate.getTime();
        const rideMinutes = Math.max(1, Math.round((arrMs - depMs) / 60_000));
        const price = pricePerSeat(Number(j.distance_km) || 0, 'economy');
        const expectedDelay = Number(delaysByJourneyId?.get(j.journey_id) ?? 0);

        return {
            ...j,
            depMs,
            arrMs,
            depIso: depDate.toISOString(),
            arrIso: arrDate.toISOString(),
            depDateKey: toDateKey(depDate),
            rideMinutes,
            price,
            expectedDelay,
            depNodeId: `DEP:${j.journey_id}`,
            arrNodeId: `ARR:${j.journey_id}`,
        };
    });

    // Index departures by station for fast transfer edge creation
    const depsByStation = new Map();

    for (const pj of parsed) {
        addNode({
            nodeId: pj.depNodeId,
            stationId: pj.origin_station_id,
            stationName: pj.origin_station_name,
            city: pj.origin_city,
            timeMs: pj.depMs,
            timeIso: pj.depIso,
        });
        addNode({
            nodeId: pj.arrNodeId,
            stationId: pj.destination_station_id,
            stationName: pj.destination_station_name,
            city: pj.destination_city,
            timeMs: pj.arrMs,
            timeIso: pj.arrIso,
        });

        if (!depsByStation.has(pj.origin_station_id)) {
            depsByStation.set(pj.origin_station_id, []);
        }
        depsByStation.get(pj.origin_station_id).push(pj);

        // Ride edge: DEP(origin, t_dep) -> ARR(dest, t_arr)
        addEdge(pj.depNodeId, {
            to: pj.arrNodeId,
            kind: 'ride',
            journey: pj,
            fromStationId: pj.origin_station_id,
            fromCity: pj.origin_city,
            toStationId: pj.destination_station_id,
            toCity: pj.destination_city,
            rideMinutes: pj.rideMinutes,
            waitMinutes: 0,
            price: pj.price,
            delay: pj.expectedDelay,
            isTransfer: false,
        });

        // Boarding edge from virtual START for journeys leaving the origin station
        if (pj.origin_station_id === originStationId && (!date || pj.depDateKey === date)) {
            addEdge('START', {
                to: pj.depNodeId,
                kind: 'board',
                journey: null,
                fromStationId: pj.origin_station_id,
                fromCity: pj.origin_city,
                toStationId: pj.origin_station_id,
                toCity: pj.origin_city,
                rideMinutes: 0,
                waitMinutes: 0,
                price: 0,
                delay: 0,
                isTransfer: false,
            });
        }
    }

    // Transfer edges: ARR(station, t_arr) -> DEP(station, t_dep) when wait window is valid
    for (const legA of parsed) {
        const candidates = depsByStation.get(legA.destination_station_id) || [];
        for (const legB of candidates) {
            if (legB.destination_station_id === legA.origin_station_id) continue; // avoid immediate U-turn
            const waitMinutes = Math.round((legB.depMs - legA.arrMs) / 60_000);
            if (waitMinutes < minTransferMinutes || waitMinutes > maxWaitMinutes) continue;

            addEdge(legA.arrNodeId, {
                to: legB.depNodeId,
                kind: 'transfer',
                journey: null,
                fromStationId: legA.destination_station_id,
                fromCity: legA.destination_city,
                toStationId: legB.origin_station_id,
                toCity: legB.origin_city,
                rideMinutes: 0,
                waitMinutes,
                price: 0,
                delay: 0,
                isTransfer: true,
            });
        }
    }

    return { nodes, adj };
}

function computeEdgeCost(edge, weights) {
    const minutes = edge.rideMinutes + edge.waitMinutes;
    return (
        weights.time * minutes +
        weights.price * edge.price +
        weights.delay * edge.delay +
        weights.transfer * (edge.isTransfer ? 1 : 0)
    );
}

/**
 * Run Dijkstra on the Time-Expanded Graph for a specific set of weights.
 */
export function runTimeExpandedDijkstra({
    graph,
    destinationStationId,
    weights,
    maxTransfers = MAX_TRANSFERS,
    recordTrace = false,
    maxTraceSteps = MAX_TRACE_STEPS,
}) {
    const { nodes, adj } = graph;
    const pq = new MinHeap();
    const bestCost = new Map(); // stateKey -> cost
    const visited = new Set();
    const traceSteps = [];
    let traceTruncated = false;

    // The final route needs one 'path' step per ride and per transfer. That many
    // slots are kept free at the end, so a trace that ran out of room for the
    // exploration still shows the route it ended with.
    const reservedForPath = 2 * maxTransfers + 1;
    const explorationLimit = Math.max(0, maxTraceSteps - reservedForPath);

    const pushExploration = (entry) => {
        if (!recordTrace) return;
        if (traceSteps.length >= explorationLimit) {
            traceTruncated = true;
            return;
        }
        traceSteps.push({ step: traceSteps.length + 1, ...entry });
    };

    const pushPath = (entry) => {
        if (!recordTrace || traceSteps.length >= maxTraceSteps) return;
        traceSteps.push({ step: traceSteps.length + 1, ...entry });
    };

    const startKey = 'START|0';
    bestCost.set(startKey, 0);
    pq.push({
        nodeId: 'START',
        transfers: 0,
        cost: 0,
        totalTime: 0,
        totalPrice: 0,
        totalDelay: 0,
        parent: null,
        viaEdge: null,
    });

    let goalState = null;

    while (!pq.isEmpty()) {
        const curr = pq.pop();
        const stateKey = `${curr.nodeId}|${curr.transfers}`;
        if (visited.has(stateKey)) continue;
        visited.add(stateKey);

        const nodeMeta = nodes.get(curr.nodeId);
        if (curr.nodeId !== 'START' && nodeMeta) {
            pushExploration({
                type: 'visit',
                nodeId: curr.nodeId,
                stationId: nodeMeta.stationId,
                stationName: nodeMeta.stationName,
                city: nodeMeta.city,
                time: nodeMeta.timeIso,
                cost: Number(curr.cost.toFixed(2)),
                totalTime: curr.totalTime,
                totalPrice: Number(curr.totalPrice.toFixed(2)),
                totalDelay: Number(curr.totalDelay.toFixed(1)),
                transfers: curr.transfers,
            });
        }

        // Goal check: arrival node at destination station
        if (curr.nodeId.startsWith('ARR:') && nodeMeta?.stationId === destinationStationId) {
            goalState = curr;
            break;
        }

        const edges = adj.get(curr.nodeId) || [];
        for (const edge of edges) {
            const nextTransfers = curr.transfers + (edge.isTransfer ? 1 : 0);
            if (nextTransfers > maxTransfers) continue;

            const nextKey = `${edge.to}|${nextTransfers}`;
            if (visited.has(nextKey)) continue;

            const edgeCost = computeEdgeCost(edge, weights);
            const newCost = curr.cost + edgeCost;
            const prevBest = bestCost.get(nextKey);

            if (prevBest === undefined || newCost < prevBest) {
                bestCost.set(nextKey, newCost);

                if (edge.kind === 'ride' || edge.kind === 'transfer') {
                    pushExploration({
                        type: 'relax',
                        fromStationId: edge.fromStationId,
                        fromCity: edge.fromCity,
                        toStationId: edge.toStationId,
                        toCity: edge.toCity,
                        journeyId: edge.journey ? edge.journey.journey_id : null,
                        kind: edge.kind,
                        waitMinutes: edge.waitMinutes,
                        edgeCost: Number(edgeCost.toFixed(2)),
                        newCost: Number(newCost.toFixed(2)),
                    });
                }

                pq.push({
                    nodeId: edge.to,
                    transfers: nextTransfers,
                    cost: newCost,
                    totalTime: curr.totalTime + edge.rideMinutes + edge.waitMinutes,
                    totalPrice: curr.totalPrice + edge.price,
                    totalDelay: curr.totalDelay + edge.delay,
                    parent: curr,
                    viaEdge: edge,
                });
            }
        }
    }

    if (!goalState) {
        return {
            found: false,
            trace: recordTrace ? { steps: traceSteps, truncated: traceTruncated, maxSteps: maxTraceSteps } : null,
        };
    }

    // Reconstruct edges from START -> goalState
    const rawEdges = [];
    let cursor = goalState;
    while (cursor && cursor.viaEdge) {
        rawEdges.push({ edge: cursor.viaEdge, costAtNode: cursor.cost });
        cursor = cursor.parent;
    }
    rawEdges.reverse();

    const segments = [];
    const transfersList = [];
    let pendingWait = 0;

    for (const { edge, costAtNode } of rawEdges) {
        if (edge.kind === 'ride') {
            const j = edge.journey;
            segments.push({
                journey_id: j.journey_id,
                train_id: j.train_id,
                train_number: j.train_number,
                train_type: j.train_type,
                route_id: j.route_id,
                route_name: j.route_name,
                from_station_id: j.origin_station_id,
                from_station: j.origin_station_name,
                from_city: j.origin_city,
                to_station_id: j.destination_station_id,
                to_station: j.destination_station_name,
                to_city: j.destination_city,
                departure: j.depIso,
                arrival: j.arrIso,
                duration_minutes: j.rideMinutes,
                distance_km: Number(j.distance_km),
                price: Number(edge.price.toFixed(2)),
                expected_delay: Number(edge.delay.toFixed(1)),
                available_seats: Number(j.available_seats ?? 0),
                wait_before_minutes: pendingWait,
            });
            pendingWait = 0;

            pushPath({
                type: 'path',
                fromStationId: edge.fromStationId,
                fromCity: edge.fromCity,
                toStationId: edge.toStationId,
                toCity: edge.toCity,
                journeyId: j.journey_id,
                kind: 'ride',
                waitMinutes: 0,
                cost: Number(costAtNode.toFixed(2)),
            });
        } else if (edge.kind === 'transfer') {
            pendingWait = edge.waitMinutes;
            transfersList.push({
                station_id: edge.fromStationId,
                city: edge.fromCity,
                wait_minutes: edge.waitMinutes,
            });

            pushPath({
                type: 'path',
                fromStationId: edge.fromStationId,
                fromCity: edge.fromCity,
                toStationId: edge.toStationId,
                toCity: edge.toCity,
                journeyId: null,
                kind: 'transfer',
                waitMinutes: edge.waitMinutes,
                cost: Number(costAtNode.toFixed(2)),
            });
        }
    }

    const totalRideMinutes = segments.reduce((sum, s) => sum + s.duration_minutes, 0);
    const totalWaitMinutes = transfersList.reduce((sum, t) => sum + t.wait_minutes, 0);

    return {
        found: true,
        cost: Number(goalState.cost.toFixed(2)),
        segments,
        transfersDetail: transfersList,
        totals: {
            total_time_minutes: goalState.totalTime,
            ride_time_minutes: totalRideMinutes,
            wait_time_minutes: totalWaitMinutes,
            total_price: Number(goalState.totalPrice.toFixed(2)),
            expected_delay_minutes: Number(goalState.totalDelay.toFixed(1)),
            transfers: transfersList.length,
        },
        trace: recordTrace ? { steps: traceSteps, truncated: traceTruncated, maxSteps: maxTraceSteps } : null,
    };
}

const PRESET_LABELS = new Intl.ListFormat('en', { type: 'conjunction' });

/** Same trains on the same routes at the same clock times, regardless of the date. */
function itineraryKey(segments) {
    return segments
        .map((s) => {
            const dep = new Date(s.departure);
            return `${s.route_id}:${s.train_id}:${dep.getHours()}:${dep.getMinutes()}`;
        })
        .join('|');
}

function describeSharedRoutes(priorityKey, routeResult, allResults) {
    const journeyKey = (r) => r.segments.map((s) => s.journey_id).join('|');
    const sameJourneys = [];
    const sameItinerary = [];

    for (const other of VALID_PRIORITIES) {
        const res = allResults[other];
        if (other === priorityKey || !res?.found) continue;
        if (journeyKey(res) === journeyKey(routeResult)) sameJourneys.push(other);
        else if (itineraryKey(res.segments) === itineraryKey(routeResult.segments)) sameItinerary.push(other);
    }

    const notes = [];
    const options = (list) => `${PRESET_LABELS.format(list)} option${list.length > 1 ? 's' : ''}`;
    if (sameJourneys.length > 0) notes.push(`Same route as the ${options(sameJourneys)}.`);
    if (sameItinerary.length > 0) {
        notes.push(`Same route as the ${options(sameItinerary)}, on a different date.`);
    }
    return notes;
}

function buildDataDrivenExplanation(priorityKey, routeResult, allResults, bounds) {
    if (!routeResult?.found) return 'No valid route found within transfer and timing constraints.';

    const { totals, segments, transfersDetail } = routeResult;
    const transferSummary =
        totals.transfers === 0
            ? 'direct (0 transfers)'
            : `${totals.transfers} transfer${totals.transfers > 1 ? 's' : ''} (${transfersDetail
                  .map((t) => `${t.wait_minutes} min at ${t.city}`)
                  .join(', ')})`;

    const highestDelaySeg = segments.reduce(
        (worst, seg) => (seg.expected_delay > worst.expected_delay ? seg : worst),
        segments[0]
    );

    const comparisonNotes = [];
    const others = Object.entries(allResults).filter(([k, r]) => k !== priorityKey && r?.found);
    if (priorityKey === 'fastest' && others.length > 0) {
        const slowest = others.reduce(
            (max, [, r]) => (r.totals.total_time_minutes > max.totals.total_time_minutes ? r : max),
            others[0][1]
        );
        const savedMin = slowest.totals.total_time_minutes - totals.total_time_minutes;
        if (savedMin > 0) comparisonNotes.push(`saves ${savedMin} min compared to alternative option`);
    } else if (priorityKey === 'cheapest' && others.length > 0) {
        const priciest = others.reduce(
            (max, [, r]) => (r.totals.total_price > max.totals.total_price ? r : max),
            others[0][1]
        );
        const savedEgp = Number((priciest.totals.total_price - totals.total_price).toFixed(2));
        if (savedEgp > 0) comparisonNotes.push(`saves EGP ${savedEgp} compared to higher-fare options`);
    } else if (priorityKey === 'safest' && others.length > 0) {
        const riskiest = others.reduce(
            (max, [, r]) => (r.totals.expected_delay_minutes > max.totals.expected_delay_minutes ? r : max),
            others[0][1]
        );
        const avoidedDelay = Number(
            (riskiest.totals.expected_delay_minutes - totals.expected_delay_minutes).toFixed(1)
        );
        if (avoidedDelay > 0) {
            comparisonNotes.push(`avoids ${avoidedDelay} min of expected delay vs riskier alternatives`);
        }
    }

    const delayNote = `Highest segment delay: ${highestDelaySeg.route_name} (~${highestDelaySeg.expected_delay} min expected).`;
    const compText = comparisonNotes.length > 0 ? ` — ${comparisonNotes.join('; ')}` : '';

    const availabilityNotes = describeSharedRoutes(priorityKey, routeResult, allResults);
    if (priorityKey === 'fastest' && totals.total_time_minutes <= bounds.minTimeMinutes) {
        availabilityNotes.push('No faster alternative exists for this search.');
    }
    if (priorityKey === 'cheapest' && totals.total_price <= bounds.minPrice) {
        availabilityNotes.push('No cheaper alternative exists for this search.');
    }

    return [
        `Selected for ${priorityKey}: ${formatDurationText(totals.total_time_minutes)}, EGP ${totals.total_price}, ${transferSummary}${compText}.`,
        ...availabilityNotes,
        delayNote,
    ].join(' ');
}

function isValidCalendarDate(date) {
    const [y, m, d] = date.split('-').map(Number);
    const check = new Date(y, m - 1, d);
    return check.getFullYear() === y && check.getMonth() === m - 1 && check.getDate() === d;
}

function validateAndBuildWeights(customWeights) {
    if (!customWeights) return null;
    const keys = ['time', 'price', 'delay', 'transfer'];
    const parsed = {};
    for (const k of keys) {
        const val = Number(customWeights[k] ?? 0);
        if (!Number.isFinite(val) || val < 0) {
            throw createHttpError(400, `Weight '${k}' must be a non-negative number`, 'INVALID_WEIGHTS');
        }
        parsed[k] = val;
    }
    if (keys.every((k) => parsed[k] === 0)) {
        throw createHttpError(400, 'At least one weight must be greater than 0', 'INVALID_WEIGHTS');
    }
    return parsed;
}

/**
 * Pure, injectable route planner entry point.
 * Runs Time-Expanded Dijkstra across fastest, cheapest, safest (plus optional custom weights)
 * and attaches the search trace ONLY to the primary/selected priority.
 */
export async function planRoutes({
    stations,
    journeys,
    originInput,
    destinationInput,
    date = null,
    priority = DEFAULT_PRIORITY,
    customWeights = null,
    excludeJourneyIds = [],
    excludeTrainIds = [],
    delayProvider = getBatchExpectedDelays,
    referenceTime = new Date(),
    minTransferMinutes = MIN_TRANSFER_MINUTES,
    maxWaitMinutes = MAX_WAIT_MINUTES,
    maxTransfers = MAX_TRANSFERS,
    maxTraceSteps = MAX_TRACE_STEPS,
}) {
    if (priority !== undefined && priority !== null && !VALID_PRIORITIES.includes(priority)) {
        throw createHttpError(
            400,
            `Invalid priority '${priority}'. Must be one of: ${VALID_PRIORITIES.join(', ')}`,
            'INVALID_PRIORITY'
        );
    }
    const normalizedPriority = priority || DEFAULT_PRIORITY;
    const parsedCustomWeights = validateAndBuildWeights(customWeights);

    const origin = resolveStation(stations, originInput);
    const destination = resolveStation(stations, destinationInput);
    if (!origin || !destination) {
        throw createHttpError(400, 'Origin or destination station not found', 'UNKNOWN_STATION');
    }
    if (origin.station_id === destination.station_id) {
        throw createHttpError(400, 'Origin and destination stations must be different', 'SAME_STATION');
    }

    if (date) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isValidCalendarDate(date)) {
            throw createHttpError(400, 'Date must be formatted as YYYY-MM-DD', 'INVALID_DATE');
        }
        const todayKey = toDateKey(referenceTime);
        if (date < todayKey) {
            throw createHttpError(400, 'Travel date cannot be in the past', 'PAST_DATE');
        }
    }

    const refMs = new Date(referenceTime).getTime();
    const excludeJourneySet = new Set(excludeJourneyIds.map(Number).filter(Number.isFinite));
    const excludeTrainSet = new Set(excludeTrainIds.map(Number).filter(Number.isFinite));

    const candidateJourneys = journeys.filter((j) => {
        if (j.status !== 'scheduled') return false;
        if (!RUNNING_TRAIN_STATUSES.includes(j.train_status || 'active')) return false;
        if (j.available_seats !== undefined && Number(j.available_seats) <= 0) return false;
        if (excludeJourneySet.has(Number(j.journey_id))) return false;
        if (excludeTrainSet.has(Number(j.train_id))) return false;

        const depMs = new Date(j.departure_date_time).getTime();
        const arrMs = new Date(j.arrival_date_time).getTime();
        if (!Number.isFinite(depMs) || !Number.isFinite(arrMs) || arrMs <= depMs) return false;
        if (depMs <= refMs) return false;
        return true;
    });

    const delayResult = await delayProvider(candidateJourneys);
    const delaysByJourneyId = delayResult?.delaysByJourneyId ?? new Map();
    const delaySource = delayResult?.delaySource ?? 'historical_average';

    const graph = buildTimeExpandedGraph({
        journeys: candidateJourneys,
        delaysByJourneyId,
        originStationId: origin.station_id,
        date,
        minTransferMinutes,
        maxWaitMinutes,
    });

    const primaryKey = parsedCustomWeights ? 'custom' : normalizedPriority;
    const results = {};

    for (const pKey of VALID_PRIORITIES) {
        results[pKey] = runTimeExpandedDijkstra({
            graph,
            destinationStationId: destination.station_id,
            weights: PRIORITY_WEIGHTS[pKey],
            maxTransfers,
            recordTrace: primaryKey === pKey,
            maxTraceSteps,
        });
    }

    if (parsedCustomWeights) {
        results.custom = runTimeExpandedDijkstra({
            graph,
            destinationStationId: destination.station_id,
            weights: parsedCustomWeights,
            maxTransfers,
            recordTrace: true,
            maxTraceSteps,
        });
    }

    // True minimum time and fare over the same graph, so "no faster/cheaper alternative"
    // is a checked fact rather than a comparison between the three presets only.
    const lowestTotal = (weights, field) => {
        const res = runTimeExpandedDijkstra({
            graph,
            destinationStationId: destination.station_id,
            weights,
            maxTransfers,
        });
        return res.found ? res.totals[field] : null;
    };
    const bounds = {
        minTimeMinutes: lowestTotal({ time: 1, price: 0, delay: 0, transfer: 0 }, 'total_time_minutes'),
        minPrice: lowestTotal({ time: 0, price: 1, delay: 0, transfer: 0 }, 'total_price'),
    };

    const recommendations = {};
    for (const [k, res] of Object.entries(results))
         {
        recommendations[k] = res.found
            ? {
                  found: true,
                  priority: k,
                  cost: res.cost,
                  totals: res.totals,
                  segments: res.segments,
                  transfersDetail: res.transfersDetail,
                  explanation: buildDataDrivenExplanation(k, res, results, bounds),
              }
            : {
                  found: false,
                  priority: k,
                  segments: [],
                  explanation: 'No valid route found within timing and transfer limits.',
              };
    }

    const anyFound = Object.values(results).some((r) => r.found);
    const primaryTrace = results[primaryKey]?.trace ?? { steps: [], truncated: false, maxSteps: maxTraceSteps };

    return {
        found: anyFound,
        origin: { station_id: origin.station_id, station_name: origin.station_name, city: origin.city },
        destination: {
            station_id: destination.station_id,
            station_name: destination.station_name,
            city: destination.city,
        },
        date,
        selectedPriority: primaryKey,
        delaySource,
        fallbackReason: delayResult?.fallbackReason || null,
        recommendations,
        trace: primaryTrace,
        meta: {
            referenceTime: new Date(referenceTime).toISOString(),
            stationCount: stations.length,
            totalScheduledJourneys: journeys.length,
            candidateJourneyCount: candidateJourneys.length,
            excludedJourneyIds: [...excludeJourneySet],
            excludedTrainIds: [...excludeTrainSet],
            fallbackReason: delayResult?.fallbackReason || null,
        },
    };
}

/**
 * Convenience DB-backed wrapper used by HTTP controllers & demo scripts.
 */
export async function recommendRoutesFromDb(options) {
    const referenceTime = options.referenceTime || new Date();
    const { stations, journeys } = await loadNetworkFromDb({ referenceTime });
    return planRoutes({
        stations,
        journeys,
        delayProvider: getBatchExpectedDelays,
        referenceTime,
        ...options,
    });
}

/**
 * Compute per-route expected delay at a given hour (0..23) and optional date/month.
 */
export async function getDelayHeatmap({
    routes,
    hour = new Date().getHours(),
    date = null,
    month = null,
    delayProvider = getBatchExpectedDelays,
    referenceTime = new Date(),
}) {
    const h = Number(hour);
    if (!Number.isInteger(h) || h < 0 || h > 23) {
        throw createHttpError(400, 'Hour must be an integer between 0 and 23', 'INVALID_HOUR');
    }

    const ref = new Date(referenceTime);
    let probeDate;

    if (date !== null && date !== undefined && String(date).trim() !== '') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
            throw createHttpError(400, 'Date must be formatted as YYYY-MM-DD', 'INVALID_DATE');
        }
        const [y, m, d] = String(date).split('-').map(Number);
        probeDate = new Date(y, m - 1, d, h, 0, 0);
        if (probeDate.getFullYear() !== y || probeDate.getMonth() !== m - 1 || probeDate.getDate() !== d) {
            throw createHttpError(400, 'Invalid calendar date', 'INVALID_DATE');
        }
    } else if (month !== null && month !== undefined && String(month).trim() !== '') {
        const m = Number(month);
        if (!Number.isInteger(m) || m < 1 || m > 12) {
            throw createHttpError(400, 'Month must be an integer between 1 and 12', 'INVALID_MONTH');
        }
        probeDate = new Date(ref.getFullYear(), m - 1, Math.min(ref.getDate(), 28), h, 0, 0);
    } else {
        probeDate = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), h, 0, 0);
    }

    const usedMonth = probeDate.getMonth() + 1;
    const usedWeekday = (probeDate.getDay() + 6) % 7; // 0=Mon..6=Sun (matches Python)

    const syntheticJourneys = routes.map((r) => ({
        journey_id: r.route_id,
        route_id: r.route_id,
        route_name: r.route_name,
        origin_city: r.origin_city,
        destination_city: r.destination_city,
        distance_km: r.distance_km,
        departure_date_time: probeDate,
        train_type: 'express',
    }));

    const { delaysByJourneyId, delaySource, fallbackReason } = await delayProvider(syntheticJourneys);

    const heatmap = routes.map((r) => {
        const expectedDelay = Number(delaysByJourneyId.get(r.route_id) ?? 0);
        const severity = expectedDelay >= 30 ? 'high' : expectedDelay >= 18 ? 'medium' : 'low';
        return {
            route_id: r.route_id,
            route_name: r.route_name,
            origin_station: r.origin_station,
            origin_city: r.origin_city,
            destination_station: r.destination_station,
            destination_city: r.destination_city,
            distance_km: Number(r.distance_km),
            expected_delay_minutes: expectedDelay,
            severity,
        };
    });

    return {
        hour: h,
        month: usedMonth,
        weekday: usedWeekday,
        delaySource,
        fallbackReason: fallbackReason || null,
        routes: heatmap,
    };
}

export async function getDelayHeatmapFromDb({ hour, date, month } = {}) {
    const [routes] = await pool.query(`
        SELECT
            r.route_id,
            r.route_name,
            r.distance_km,
            s1.station_name AS origin_station,
            s1.city AS origin_city,
            s2.station_name AS destination_station,
            s2.city AS destination_city
        FROM route r
        JOIN station s1 ON r.origin_station_id = s1.station_id
        JOIN station s2 ON r.destination_station_id = s2.station_id
        ORDER BY r.route_id
    `);
    return getDelayHeatmap({ routes, hour, date, month });
}
