/**
 * Time-Expanded Dijkstra: the Smart Route Planner's first routing engine.
 *
 * The planner now answers with a single Pareto search (see paretoRaptor.js).
 * This engine is kept as the reference it was checked against: the unit tests
 * and the routing benchmark (backend/benchmarks) run both on the same
 * timetables and require the same best cost for every weighting.
 */
import { pricePerSeat } from '../../config/pricing.js';
import { MIN_TRANSFER_MINUTES, MAX_WAIT_MINUTES, MAX_TRANSFERS, MAX_TRACE_STEPS } from '../../config/routePlanner.config.js';
import { toDateKey } from './timetable.js';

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

export function computeEdgeCost(edge, weights) {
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
