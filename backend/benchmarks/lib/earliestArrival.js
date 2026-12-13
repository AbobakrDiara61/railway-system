/**
 * Earliest-arrival search ("leave at or after τ, arrive as early as
 * possible") with four classic algorithms. All of them follow the planner's
 * rules: at most MAX_TRANSFERS changes, each change waits 15..240 minutes,
 * no going straight back. Each returns the arrival time in ms, or Infinity.
 *
 * The maximum wait means an earlier arrival at a station is not always
 * better (it can miss a train that a later arrival catches), so each
 * algorithm keeps every useful arrival, not just the earliest one per station.
 */
import { buildTimeExpandedGraph, MinHeap } from '../../src/services/routing/timeExpandedDijkstra.js';
import { lowerBound, transferTargets } from '../../src/services/routing/timetable.js';

const RULES = { minTransfer: 15, maxWait: 240, maxTransfers: 2 };
const MIN = 60_000;

/** The planner's time-expanded graph for one origin (rebuilt for every query, as the planner did). */
export function teGraph({ journeys, delays, origin }) {
    return buildTimeExpandedGraph({ journeys, delaysByJourneyId: delays, originStationId: origin });
}

/** Time-expanded Dijkstra: searches that graph by event time. */
export function teDijkstra({ graph, destination, departAfter }) {
    const heap = new MinHeap();
    const done = new Set();
    for (const edge of graph.adj.get('START')) {
        const node = graph.nodes.get(edge.to);
        if (node.timeMs >= departAfter) heap.push({ nodeId: edge.to, transfers: 0, cost: node.timeMs });
    }
    while (!heap.isEmpty()) {
        const cur = heap.pop();
        const key = `${cur.nodeId}|${cur.transfers}`;
        if (done.has(key)) continue;
        done.add(key);
        const node = graph.nodes.get(cur.nodeId);
        if (cur.nodeId.startsWith('ARR:') && node.stationId === destination) return cur.cost;
        for (const edge of graph.adj.get(cur.nodeId) ?? []) {
            const transfers = cur.transfers + (edge.isTransfer ? 1 : 0);
            if (transfers > RULES.maxTransfers || done.has(`${edge.to}|${transfers}`)) continue;
            heap.push({ nodeId: edge.to, transfers, cost: graph.nodes.get(edge.to).timeMs });
        }
    }
    return Infinity;
}

/** Time-dependent Dijkstra: no graph is built; a trip's next trains come from the timetable when it is settled. */
export function tdDijkstra({ timetable, origin, destination, departAfter }) {
    const heap = new MinHeap();
    const legs = new Map(); // trip index -> fewest trains used to reach it
    const entry = timetable.departures.get(origin);
    if (!entry) return Infinity;
    for (let i = lowerBound(entry.times, departAfter); i < entry.trips.length; i++) {
        const trip = entry.trips[i];
        legs.set(trip.index, 1);
        heap.push({ trip, legs: 1, cost: trip.arrMs });
    }
    const settled = new Set();
    while (!heap.isEmpty()) {
        const cur = heap.pop();
        if (settled.has(cur.trip.index) || legs.get(cur.trip.index) !== cur.legs) continue;
        settled.add(cur.trip.index);
        if (cur.trip.destination_station_id === destination) return cur.trip.arrMs;
        if (cur.legs > RULES.maxTransfers) continue;
        for (const { trip } of transferTargets(timetable, cur.trip, RULES.minTransfer, RULES.maxWait)) {
            const known = legs.get(trip.index);
            if (settled.has(trip.index) || (known !== undefined && known <= cur.legs + 1)) continue;
            legs.set(trip.index, cur.legs + 1);
            heap.push({ trip, legs: cur.legs + 1, cost: trip.arrMs });
        }
    }
    return Infinity;
}

/** Connection Scan: one pass over all trips in departure order, no queue at all. */
export function csa({ timetable, origin, destination, departAfter }) {
    const arrivals = new Map(); // station -> arrivals sorted by time: { arrMs, legs, from }
    const { trips } = timetable;
    let best = Infinity;
    const depTimes = timetable.depTimes ?? (timetable.depTimes = trips.map((t) => t.depMs));

    for (let i = lowerBound(depTimes, departAfter); i < trips.length; i++) {
        const t = trips[i];
        if (t.depMs >= best) break; // nothing later can arrive earlier
        if (t.arrMs >= best) continue;
        let legs = Infinity;
        if (t.origin_station_id === origin) legs = 1;
        else {
            const list = arrivals.get(t.origin_station_id);
            if (list) {
                // Arrivals whose rounded wait is 15..240 minutes before this departure
                let j = lowerBound(list.times, t.depMs - (RULES.maxWait + 0.5) * MIN);
                for (; j < list.items.length; j++) {
                    const a = list.items[j];
                    const wait = Math.round((t.depMs - a.arrMs) / MIN);
                    if (wait < RULES.minTransfer) break;
                    if (wait > RULES.maxWait || a.from === t.destination_station_id) continue;
                    if (a.legs + 1 < legs) legs = a.legs + 1;
                }
            }
        }
        if (legs > RULES.maxTransfers + 1) continue;
        if (t.destination_station_id === destination) {
            best = t.arrMs;
            continue;
        }
        let list = arrivals.get(t.destination_station_id);
        if (!list) arrivals.set(t.destination_station_id, (list = { times: [], items: [] }));
        const at = lowerBound(list.times, t.arrMs);
        list.times.splice(at, 0, t.arrMs);
        list.items.splice(at, 0, { arrMs: t.arrMs, legs, from: t.origin_station_id });
    }
    return best;
}

/** Groups each station's departures by destination: RAPTOR's routes (each route here has two stops). */
export function raptorRoutes(timetable) {
    if (timetable.routes) return timetable.routes;
    const routes = new Map();
    for (const [station, entry] of timetable.departures) {
        const byTo = new Map();
        for (const trip of entry.trips) {
            let r = byTo.get(trip.destination_station_id);
            if (!r) byTo.set(trip.destination_station_id, (r = { to: trip.destination_station_id, trips: [], times: [] }));
            r.trips.push(trip);
            r.times.push(trip.depMs);
        }
        routes.set(station, [...byTo.values()]);
    }
    return (timetable.routes = routes);
}

/** RAPTOR: round k scans the routes leaving the stations reached in round k-1. */
export function raptor({ timetable, origin, destination, departAfter }) {
    const routes = raptorRoutes(timetable);
    const reached = new Set();
    let best = Infinity;
    // Round 1 boards anything leaving the origin; later rounds board within each arrival's transfer window.
    let marked = new Map([[origin, [{ arrMs: departAfter, from: null, first: true }]]]);

    for (let round = 1; round <= RULES.maxTransfers + 1 && marked.size > 0; round++) {
        const next = new Map();
        for (const [station, arrivalsHere] of marked) {
            for (const route of routes.get(station) ?? []) {
                for (const a of arrivalsHere) {
                    if (a.from === route.to) continue;
                    const fromMs = a.first ? a.arrMs : a.arrMs + (RULES.minTransfer - 0.5) * MIN;
                    for (let i = lowerBound(route.times, fromMs); i < route.trips.length; i++) {
                        const trip = route.trips[i];
                        if (trip.depMs >= best) break;
                        if (!a.first) {
                            const wait = Math.round((trip.depMs - a.arrMs) / MIN);
                            if (wait > RULES.maxWait) break;
                            if (wait < RULES.minTransfer) continue;
                        }
                        if (reached.has(trip.index) || trip.arrMs >= best) continue;
                        reached.add(trip.index);
                        if (trip.destination_station_id === destination) {
                            best = trip.arrMs;
                            continue;
                        }
                        if (round > RULES.maxTransfers) continue;
                        let list = next.get(trip.destination_station_id);
                        if (!list) next.set(trip.destination_station_id, (list = []));
                        list.push({ arrMs: trip.arrMs, from: station, first: false });
                    }
                }
            }
        }
        marked = next;
    }
    return best;
}
