/**
 * The search the route planner page replays ("Algorithm exploration").
 *
 * The answers come from McRAPTOR (paretoRaptor.js), whose rounds and Pareto
 * labels are hard to follow on a map. The replay shows a time-dependent
 * Dijkstra for the selected weighting instead, the textbook version: a queue
 * ordered by score, take the lowest, try every train you can change to, stop
 * when the destination comes out of the queue. It finds the same best score:
 * a queue entry is a (train, changes so far) pair and the score only grows
 * along a trip, so the first destination taken from the queue is optimal
 * (checked against McRAPTOR in tests/dijkstraTrace.test.js).
 *
 * Steps keep the planner's trace format ('visit', 'relax', 'path', see
 * routePlanner.service.js) and add `text`, a sentence that says what the
 * search does, and `queueSize`, the number of entries still waiting.
 */
import { MAX_TRANSFERS, MAX_TRACE_STEPS, MAX_WAIT_MINUTES, MIN_TRANSFER_MINUTES } from '../../config/routePlanner.config.js';
import { transferTargets } from './timetable.js';
import { legsOf, weightedCost } from './paretoRaptor.js';

const round2 = (n) => Number(n.toFixed(2));
const clock = (ms) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const trainName = (t) => (t.train_number ? `train ${t.train_number}` : `journey ${t.journey_id}`);

/** Smallest score first; ties go to the shorter, then fewer changes, then cheaper, then less delay. */
const before = (a, b) =>
    a.cost - b.cost || a.time - b.time || a.transfers - b.transfers || a.price - b.price || a.delay - b.delay || a.seq - b.seq;

class Queue {
    constructor() {
        this.items = [];
    }
    get size() {
        return this.items.length;
    }
    push(item) {
        const h = this.items;
        h.push(item);
        for (let i = h.length - 1; i > 0; ) {
            const p = (i - 1) >> 1;
            if (before(h[p], h[i]) <= 0) break;
            [h[p], h[i]] = [h[i], h[p]];
            i = p;
        }
    }
    pop() {
        const h = this.items;
        const top = h[0];
        const last = h.pop();
        if (h.length) {
            h[0] = last;
            for (let i = 0; ; ) {
                const l = 2 * i + 1;
                const r = l + 1;
                let m = i;
                if (l < h.length && before(h[l], h[m]) < 0) m = l;
                if (r < h.length && before(h[r], h[m]) < 0) m = r;
                if (m === i) break;
                [h[m], h[i]] = [h[i], h[m]];
                i = m;
            }
        }
        return top;
    }
}

/**
 * Runs the Dijkstra for `weights` and records it. `option` is the planner's
 * answer for the same weights (a McRAPTOR label): the trace ends with its legs,
 * so the replay always finishes on the route the card shows.
 */
export function dijkstraTrace({
    timetable,
    origin,
    destination,
    date = null,
    weights,
    option = null,
    minTransferMinutes = MIN_TRANSFER_MINUTES,
    maxWaitMinutes = MAX_WAIT_MINUTES,
    maxTransfers = MAX_TRANSFERS,
    maxSteps = MAX_TRACE_STEPS,
}) {
    const steps = [];
    let truncated = false;
    // Room is kept at the end for the final route: up to maxTransfers + 1 rides and maxTransfers changes.
    const explorationLimit = Math.max(0, maxSteps - (2 * maxTransfers + 1));
    const queue = new Queue();
    const push = (entry, limit = explorationLimit) => {
        if (steps.length >= limit) {
            truncated = true;
            return false;
        }
        steps.push({ step: steps.length + 1, ...entry, queueSize: queue.size });
        return true;
    };

    const best = new Map(); // "tripIndex|changes" -> lowest score queued
    const done = new Set();
    let seq = 0;
    const enqueue = (entry) => {
        const key = `${entry.trip.index}|${entry.transfers}`;
        if (done.has(key) || (best.has(key) && best.get(key) <= entry.cost)) return false;
        best.set(key, entry.cost);
        queue.push({ ...entry, seq: seq++ });
        return true;
    };
    const rideStep = (entry, text) =>
        push({
            type: 'relax',
            kind: 'ride',
            fromStationId: entry.trip.origin_station_id,
            fromCity: entry.trip.origin_city,
            toStationId: entry.trip.destination_station_id,
            toCity: entry.trip.destination_city,
            journeyId: entry.trip.journey_id,
            waitMinutes: 0,
            edgeCost: round2(entry.cost - (entry.parent?.cost ?? 0)),
            newCost: round2(entry.cost),
            text,
        });

    const ride = (t) => weights.time * t.rideMinutes + weights.price * t.price + weights.delay * t.expectedDelay;
    const startTrips = (timetable.departures.get(origin.station_id)?.trips ?? []).filter(
        (t) => !date || t.depDateKey === date
    );

    push({
        type: 'visit',
        nodeId: 'START',
        stationId: origin.station_id,
        stationName: origin.station_name,
        city: origin.city,
        time: null,
        cost: 0,
        totalTime: 0,
        totalPrice: 0,
        totalDelay: 0,
        transfers: 0,
        text: `Start at ${origin.city}. Every train leaving ${origin.city}${date ? ` on ${date}` : ''} goes into the queue with its score (${startTrips.length} trains). The lowest score is always taken out next.`,
    });
    for (const trip of startTrips) {
        const entry = {
            trip,
            parent: null,
            transfers: 0,
            cost: ride(trip),
            time: trip.rideMinutes,
            price: trip.price,
            delay: trip.expectedDelay,
        };
        if (enqueue(entry)) {
            rideStep(
                entry,
                `Add to the queue: ${trainName(trip)} ${trip.origin_city} → ${trip.destination_city}, leaves ${clock(trip.depMs)}, score ${round2(entry.cost)}.`
            );
        }
    }

    let reached = null;
    while (queue.size) {
        const cur = queue.pop();
        const key = `${cur.trip.index}|${cur.transfers}`;
        if (done.has(key)) continue;
        done.add(key);
        const t = cur.trip;
        const isDestination = t.destination_station_id === destination.station_id;
        const atLimit = cur.transfers >= maxTransfers;
        let text = `Take the lowest score out of the queue: ${trainName(t)} reaches ${t.destination_city} at ${clock(t.arrMs)} (score ${round2(cur.cost)}, ${cur.transfers} change${cur.transfers === 1 ? '' : 's'}).`;
        if (isDestination) text += ` It is the destination, and nothing left in the queue scores lower: this is the best route. Stop.`;
        else if (atLimit) text += ` It already has ${maxTransfers} changes, the most allowed, so no trains are added from here.`;
        else text += ` Now try every train leaving ${t.destination_city} ${minTransferMinutes} min to ${maxWaitMinutes / 60} h later.`;
        push({
            type: 'visit',
            nodeId: `ARR:${t.journey_id}:${cur.transfers}`,
            stationId: t.destination_station_id,
            stationName: t.destination_station_name,
            city: t.destination_city,
            time: t.arrIso,
            cost: round2(cur.cost),
            totalTime: cur.time,
            totalPrice: round2(cur.price),
            totalDelay: Number(cur.delay.toFixed(1)),
            transfers: cur.transfers,
            text,
        });
        if (isDestination) {
            reached = cur;
            break;
        }
        if (atLimit) continue;

        for (const { trip, waitMinutes } of transferTargets(timetable, t, minTransferMinutes, maxWaitMinutes)) {
            const entry = {
                trip,
                parent: cur,
                transfers: cur.transfers + 1,
                cost: cur.cost + weights.time * waitMinutes + weights.transfer + ride(trip),
                time: cur.time + waitMinutes + trip.rideMinutes,
                price: cur.price + trip.price,
                delay: cur.delay + trip.expectedDelay,
            };
            if (!enqueue(entry)) continue;
            push({
                type: 'relax',
                kind: 'transfer',
                fromStationId: trip.origin_station_id,
                fromCity: trip.origin_city,
                toStationId: trip.origin_station_id,
                toCity: trip.origin_city,
                journeyId: null,
                waitMinutes,
                edgeCost: round2(weights.time * waitMinutes + weights.transfer),
                newCost: round2(cur.cost + weights.time * waitMinutes + weights.transfer),
                text: `Change trains at ${trip.origin_city}: wait ${waitMinutes} min.`,
            });
            rideStep(
                entry,
                `Add to the queue: ${trainName(trip)} ${trip.origin_city} → ${trip.destination_city}, leaves ${clock(trip.depMs)}, score ${round2(entry.cost)}.`
            );
        }
    }

    if (!reached) {
        push(
            {
                type: 'visit',
                nodeId: 'END',
                stationId: destination.station_id,
                stationName: destination.station_name,
                city: destination.city,
                time: null,
                cost: null,
                totalTime: null,
                totalPrice: null,
                totalDelay: null,
                transfers: null,
                text: `The queue is empty and ${destination.city} was never reached: no route fits the timing and change limits.`,
            },
            maxSteps
        );
    }

    // The final route: the planner's answer for these weights (the same score as `reached`).
    if (option) {
        let costSoFar = 0;
        for (const leg of legsOf(option)) {
            const t = leg.trip;
            if (leg.parent) {
                costSoFar += weights.time * leg.waitMinutes + weights.transfer;
                push(
                    {
                        type: 'path',
                        kind: 'transfer',
                        fromStationId: t.origin_station_id,
                        fromCity: t.origin_city,
                        toStationId: t.origin_station_id,
                        toCity: t.origin_city,
                        journeyId: null,
                        waitMinutes: leg.waitMinutes,
                        cost: round2(costSoFar),
                        text: `Best route: change at ${t.origin_city} after ${leg.waitMinutes} min.`,
                    },
                    maxSteps
                );
            }
            costSoFar = weightedCost(leg, weights);
            push(
                {
                    type: 'path',
                    kind: 'ride',
                    fromStationId: t.origin_station_id,
                    fromCity: t.origin_city,
                    toStationId: t.destination_station_id,
                    toCity: t.destination_city,
                    journeyId: t.journey_id,
                    waitMinutes: 0,
                    cost: round2(costSoFar),
                    text: `Best route: ${trainName(t)} ${t.origin_city} ${clock(t.depMs)} → ${t.destination_city} ${clock(t.arrMs)}.`,
                },
                maxSteps
            );
        }
    }

    return {
        algorithm: 'dijkstra',
        steps,
        truncated,
        maxSteps,
        bestCost: reached ? round2(reached.cost) : null,
    };
}
