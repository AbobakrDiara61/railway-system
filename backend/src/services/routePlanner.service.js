import pool from '../config/db.js';
import { RUNNING_TRAIN_STATUSES } from '../config/constants.js';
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
import { buildTimetable, toDateKey } from './routing/timetable.js';
import { paretoSearch, pickBest, legsOf } from './routing/paretoRaptor.js';
import { dijkstraTrace } from './routing/dijkstraTrace.js';

// The earlier engine stays importable from here (the tests and the benchmark use it).
export { MinHeap, buildTimeExpandedGraph, runTimeExpandedDijkstra } from './routing/timeExpandedDijkstra.js';

/**
 * Routing engine: one McRAPTOR Pareto search per request (routing/paretoRaptor.js).
 * The three presets, the custom sliders and the "no faster / no cheaper" checks
 * are all picks from its Pareto set. docs/ALGORITHM_ANALYSIS.md explains why this
 * engine was chosen over Time-Expanded Dijkstra, CSA and RAPTOR.
 */

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * TRACE FORMAT (consumed by the Frontend SVG Algorithm Replay)
 * ─────────────────────────────────────────────────────────────────────────────
 * Returned ONLY for the selected/primary priority, capped at MAX_TRACE_STEPS (450).
 *
 * Each entry in `trace.steps` has `step` (1-based integer) and `type`:
 *
 * The search reaches stations by rides ('relax', kind 'ride'), after waiting to
 * change trains ('relax', kind 'transfer'); costs are scored with the weights of
 * the selected priority.
 *
 * 1) 'visit' — emitted at the origin, then each time the search keeps a new way of
 *    reaching a station (a journey no other journey to that train beats):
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
 * 2) 'relax' — emitted for each ride or change of train on such a new way:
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


function createHttpError(statusCode, message, code = 'ROUTE_PLANNER_ERROR') {
    const err = new Error(message);
    err.statusCode = statusCode;
    err.code = code;
    return err;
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

/** One Pareto option in the planner's route format (segments, transfers, totals). */
function toRouteResult(pick) {
    if (!pick) return { found: false };
    const option = pick.option;
    const segments = [];
    const transfersDetail = [];
    for (const leg of legsOf(option)) {
        const j = leg.trip;
        if (leg.parent) {
            transfersDetail.push({ station_id: j.origin_station_id, city: j.origin_city, wait_minutes: leg.waitMinutes });
        }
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
            price: Number(j.price.toFixed(2)),
            expected_delay: Number(j.expectedDelay.toFixed(1)),
            available_seats: Number(j.available_seats ?? 0),
            wait_before_minutes: leg.waitMinutes,
        });
    }
    const rideMinutes = segments.reduce((sum, s) => sum + s.duration_minutes, 0);
    return {
        found: true,
        cost: Number(pick.cost.toFixed(2)),
        segments,
        transfersDetail,
        totals: {
            total_time_minutes: option.time,
            ride_time_minutes: rideMinutes,
            wait_time_minutes: option.time - rideMinutes,
            total_price: Number(option.price.toFixed(2)),
            expected_delay_minutes: Number(option.delay.toFixed(1)),
            transfers: option.transfers,
        },
    };
}

const MAX_ALTERNATIVES = 12;

/**
 * The Pareto set as the page can list it: every journey no other journey
 * beats on time, fare, expected delay and changes at once, quickest first,
 * each marked with the presets that chose it.
 */
function describeAlternatives(options, picks) {
    return [...options]
        .sort((a, b) => a.time - b.time || a.price - b.price || a.delay - b.delay || a.transfers - b.transfers)
        .slice(0, MAX_ALTERNATIVES)
        .map((option) => {
            const route = toRouteResult({ option, cost: 0 });
            return {
                totals: route.totals,
                segments: route.segments,
                chosenFor: Object.keys(picks).filter((k) => picks[k]?.option === option),
            };
        });
}

/**
 * Pure, injectable route planner entry point.
 * One McRAPTOR Pareto search answers fastest, cheapest, safest (plus optional custom weights);
 * the replay trace (a Dijkstra, routing/dijkstraTrace.js) is made for the primary/selected priority only.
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

    const timetable = buildTimetable(candidateJourneys, delaysByJourneyId);
    const primaryKey = parsedCustomWeights ? 'custom' : normalizedPriority;
    const primaryWeights = parsedCustomWeights ?? PRIORITY_WEIGHTS[primaryKey];

    const { options } = paretoSearch({
        timetable,
        originStationId: origin.station_id,
        destinationStationId: destination.station_id,
        date,
        minTransferMinutes,
        maxWaitMinutes,
        maxTransfers,
    });

    // Every weighting's best journey is in the Pareto set: each answer is a pick.
    const weightsFor = { ...PRIORITY_WEIGHTS, ...(parsedCustomWeights ? { custom: parsedCustomWeights } : {}) };
    const results = {};
    const picks = {};
    for (const pKey of [...VALID_PRIORITIES, ...(parsedCustomWeights ? ['custom'] : [])]) {
        picks[pKey] = pickBest(options, weightsFor[pKey]);
        results[pKey] = toRouteResult(picks[pKey]);
    }
    // The replay is a Dijkstra for the selected weights: easier to follow than
    // McRAPTOR's rounds, with the same best score; it ends on the card's route.
    const primaryTrace = dijkstraTrace({
        timetable,
        origin,
        destination,
        date,
        weights: primaryWeights,
        option: picks[primaryKey]?.option ?? null,
        minTransferMinutes,
        maxWaitMinutes,
        maxTransfers,
        maxSteps: maxTraceSteps,
    });

    // True minimum time and fare over all journeys, so "no faster/cheaper alternative"
    // is a checked fact rather than a comparison between the three presets only.
    const lowest = (field) => (options.length ? Math.min(...options.map((o) => o[field])) : null);
    const minPrice = lowest('price');
    const bounds = {
        minTimeMinutes: lowest('time'),
        minPrice: minPrice === null ? null : Number(minPrice.toFixed(2)),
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
        alternatives: describeAlternatives(options, picks),
        trace: primaryTrace,
        meta: {
            algorithm: 'mcraptor',
            paretoOptionCount: options.length,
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
