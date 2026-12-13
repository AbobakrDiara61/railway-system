/**
 * One full recommendation request: the three presets (fastest, cheapest,
 * safest), one custom slider setting, and the true minimum time and fare the
 * explanations quote. That is six weightings, as planRoutes asks for them.
 */
import { PRIORITY_WEIGHTS } from '../../src/config/routePlanner.config.js';
import { buildTimeExpandedGraph, runTimeExpandedDijkstra, MinHeap } from '../../src/services/routing/timeExpandedDijkstra.js';
import { buildTimetable, transferTargets } from '../../src/services/routing/timetable.js';
import { paretoSearch, pickBest } from '../../src/services/routing/paretoRaptor.js';

export const CUSTOM_WEIGHTS = { time: 0.5, price: 0.5, delay: 1, transfer: 20 };
export const WEIGHTINGS = {
    fastest: PRIORITY_WEIGHTS.fastest,
    cheapest: PRIORITY_WEIGHTS.cheapest,
    safest: PRIORITY_WEIGHTS.safest,
    custom: CUSTOM_WEIGHTS,
    minTime: { time: 1, price: 0, delay: 0, transfer: 0 },
    minPrice: { time: 0, price: 1, delay: 0, transfer: 0 },
};
const RULES = { minTransfer: 15, maxWait: 240, maxTransfers: 2 };

/** Each answer as { found, cost } per weighting. */
const answer = (cost) => (cost === null || cost === undefined ? { found: false } : { found: true, cost });

/**
 * Each engine in two phases: `prepare` turns the journey rows into what it
 * searches (the planner does this on every request), `search` answers the
 * six weightings from it.
 */
export const ENGINES = {
    'Current: TE-Dijkstra x6': {
        prepare: ({ journeys, delays, origin, date }) =>
            buildTimeExpandedGraph({ journeys, delaysByJourneyId: delays, originStationId: origin, date }),
        search: (graph, { destination }) => {
            const answers = {};
            for (const [name, weights] of Object.entries(WEIGHTINGS)) {
                const res = runTimeExpandedDijkstra({ graph, destinationStationId: destination, weights });
                answers[name] = answer(res.found ? res.cost : null);
            }
            return { answers };
        },
    },
    'TD-Dijkstra x6 (no graph)': {
        prepare: ({ journeys, delays }) => buildTimetable(journeys, delays),
        search: (timetable, { origin, destination, date }) => {
            const answers = {};
            for (const [name, weights] of Object.entries(WEIGHTINGS)) {
                answers[name] = answer(lazyDijkstra({ timetable, origin, destination, date, weights }));
            }
            return { answers };
        },
    },
    'McRAPTOR, no target pruning': {
        prepare: ({ journeys, delays }) => buildTimetable(journeys, delays),
        search: (timetable, ctx) => mcRaptorSearch(timetable, ctx, false),
    },
    'McRAPTOR + re-rank': {
        prepare: ({ journeys, delays }) => buildTimetable(journeys, delays),
        search: (timetable, ctx) => mcRaptorSearch(timetable, ctx, true),
    },
};

/** Size of the time-expanded graph, for the report. */
export function graphSize(graph) {
    let edges = 0;
    for (const list of graph.adj.values()) edges += list.length;
    return { nodes: graph.nodes.size, edges };
}

/** Time-dependent Dijkstra over trips, one run per weighting, no graph built. */
export function lazyDijkstra({ timetable, origin, destination, date, weights }) {
    const heap = new MinHeap();
    const best = new Map(); // "trip|transfers" -> cost
    const done = new Set();
    for (const trip of timetable.departures.get(origin)?.trips ?? []) {
        if (date && trip.depDateKey !== date) continue;
        const cost = weights.time * trip.rideMinutes + weights.price * trip.price + weights.delay * trip.expectedDelay;
        const key = `${trip.index}|0`;
        if (best.has(key) && best.get(key) <= cost) continue;
        best.set(key, cost);
        heap.push({ trip, transfers: 0, cost });
    }
    while (!heap.isEmpty()) {
        const cur = heap.pop();
        const key = `${cur.trip.index}|${cur.transfers}`;
        if (done.has(key)) continue;
        done.add(key);
        if (cur.trip.destination_station_id === destination) return cur.cost;
        if (cur.transfers >= RULES.maxTransfers) continue;
        for (const { trip, waitMinutes } of transferTargets(timetable, cur.trip, RULES.minTransfer, RULES.maxWait)) {
            const nextKey = `${trip.index}|${cur.transfers + 1}`;
            if (done.has(nextKey)) continue;
            const cost =
                cur.cost +
                weights.time * (waitMinutes + trip.rideMinutes) +
                weights.price * trip.price +
                weights.delay * trip.expectedDelay +
                weights.transfer;
            if (best.has(nextKey) && best.get(nextKey) <= cost) continue;
            best.set(nextKey, cost);
            heap.push({ trip, transfers: cur.transfers + 1, cost });
        }
    }
    return null;
}

/** McRAPTOR: one Pareto search, then every weighting is a pick from the Pareto set. */
export function mcRaptorSearch(timetable, { origin, destination, date }, targetPruning = true) {
    const { options, stats } = paretoSearch({
        timetable,
        originStationId: origin,
        destinationStationId: destination,
        date,
        targetPruning,
    });
    const answers = {};
    for (const [name, weights] of Object.entries(WEIGHTINGS)) {
        answers[name] = answer(pickBest(options, weights)?.cost ?? null);
    }
    return { answers, options, labels: stats.labelsCreated };
}
