/**
 * Round-based Pareto search (McRAPTOR) over the Rail Egypt timetable.
 *
 * McRAPTOR works in rounds: round k finds every journey that uses k trains.
 * Each Rail Egypt route has only two stops, so "scanning a route" is the same
 * as taking the departures inside the transfer window. A label is one way of
 * reaching the end of a trip, measured on four criteria that only grow along
 * a journey:
 *
 *   time       ride minutes plus waiting minutes (from the first departure)
 *   price      economy fare in EGP
 *   delay      expected delay in minutes
 *   transfers  changes of train
 *
 * A label is kept only if no other label on the same trip is at least as good
 * on all four. The labels left at the destination are the Pareto set: every
 * journey that no other journey beats on time, price, delay and transfers at
 * once. Any weighting of the four (the three presets, the custom sliders) has
 * its best journey in that set, so one search answers all of them, and
 * re-ranking the set for new weights needs no new search.
 *
 * Exactness: a trip's arrival time is fixed, so two labels on the same trip
 * can be extended by exactly the same next legs, and a label that is worse on
 * all criteria can never finish ahead. Labels are compared only on the same
 * trip, which keeps the maximum-wait rule (an earlier arrival can miss a train
 * a later one catches) exact.
 */
import { MAX_TRANSFERS, MAX_WAIT_MINUTES, MIN_TRANSFER_MINUTES } from '../../config/routePlanner.config.js';
import { transferTargets } from './timetable.js';

const EPS = 1e-9;

/** The weighted cost of a journey: the score the planner ranks by. */
export function weightedCost(totals, weights) {
    return (
        weights.time * totals.time +
        weights.price * totals.price +
        weights.delay * totals.delay +
        weights.transfer * totals.transfers
    );
}

/** `a` is at least as good as `b` on every criterion. */
function covers(a, b) {
    return (
        a.time <= b.time + EPS &&
        a.price <= b.price + EPS &&
        a.delay <= b.delay + EPS &&
        a.transfers <= b.transfers
    );
}

/** Adds `label` to `bag` unless something there covers it; drops what it beats. */
function insertPareto(bag, label) {
    for (const other of bag) if (covers(other, label)) return false;
    for (let i = bag.length - 1; i >= 0; i--) {
        if (covers(label, bag[i])) {
            bag[i].dead = true;
            bag.splice(i, 1);
        }
    }
    bag.push(label);
    return true;
}

/**
 * Pareto search from one station to another.
 *
 * Boarding is allowed on trips that leave the origin (on `date`, when given);
 * a change of train needs a wait of minTransferMinutes..maxWaitMinutes and
 * may not go straight back. The replay animation uses dijkstraTrace.js.
 *
 * Returns the Pareto set at the destination (labels with their trips linked
 * through `parent`) and counters for the benchmark.
 */
export function paretoSearch({
    timetable,
    originStationId,
    destinationStationId,
    date = null,
    minTransferMinutes = MIN_TRANSFER_MINUTES,
    maxWaitMinutes = MAX_WAIT_MINUTES,
    maxTransfers = MAX_TRANSFERS,
    targetPruning = true,
}) {
    const bags = new Map(); // trip index -> labels ending with that trip
    const target = [];
    const stats = { rounds: 0, labelsCreated: 0, labelsScanned: 0 };

    const bagOf = (trip) => {
        let bag = bags.get(trip.index);
        if (!bag) {
            bag = [];
            bags.set(trip.index, bag);
        }
        return bag;
    };

    const offer = (label, marked) => {
        if (targetPruning) {
            for (const best of target) if (covers(best, label)) return;
        }
        if (!insertPareto(bagOf(label.trip), label)) return;
        stats.labelsCreated += 1;
        if (label.trip.destination_station_id === destinationStationId) insertPareto(target, label);
        else marked.push(label);
    };

    // Round 1: every trip leaving the origin.
    let marked = [];
    const fromOrigin = timetable.departures.get(originStationId)?.trips ?? [];
    for (const trip of fromOrigin) {
        if (date && trip.depDateKey !== date) continue;
        offer(
            {
                trip,
                parent: null,
                waitMinutes: 0,
                time: trip.rideMinutes,
                price: trip.price,
                delay: trip.expectedDelay,
                transfers: 0,
            },
            marked
        );
    }
    stats.rounds = 1;

    // Rounds 2..maxTransfers+1: one more train each round.
    for (let round = 2; round <= maxTransfers + 1 && marked.length > 0; round++) {
        stats.rounds = round;
        const next = [];
        for (const label of marked) {
            if (label.dead) continue; // beaten after it was marked
            stats.labelsScanned += 1;
            for (const { trip, waitMinutes } of transferTargets(
                timetable,
                label.trip,
                minTransferMinutes,
                maxWaitMinutes
            )) {
                offer(
                    {
                        trip,
                        parent: label,
                        waitMinutes,
                        time: label.time + waitMinutes + trip.rideMinutes,
                        price: label.price + trip.price,
                        delay: label.delay + trip.expectedDelay,
                        transfers: label.transfers + 1,
                    },
                    next
                );
            }
        }
        marked = next;
    }

    return { options: target, stats };
}

/**
 * The option with the lowest weighted cost. Equal costs go to the shorter
 * trip, then fewer changes, then the lower fare, then the earlier departure,
 * so the answer does not depend on search order.
 */
export function pickBest(options, weights) {
    let best = null;
    let bestCost = Infinity;
    for (const option of options) {
        const cost = weightedCost(option, weights);
        if (best === null || cost < bestCost - EPS || (Math.abs(cost - bestCost) <= EPS && tieBreak(option, best) < 0)) {
            best = option;
            bestCost = cost;
        }
    }
    return best ? { option: best, cost: bestCost } : null;
}

function firstTrip(label) {
    let cursor = label;
    while (cursor.parent) cursor = cursor.parent;
    return cursor.trip;
}

function tieBreak(a, b) {
    return (
        a.time - b.time ||
        a.transfers - b.transfers ||
        a.price - b.price ||
        a.delay - b.delay ||
        firstTrip(a).depMs - firstTrip(b).depMs
    );
}

/** The labels of an option from the first train to the last. */
export function legsOf(option) {
    const legs = [];
    for (let cursor = option; cursor; cursor = cursor.parent) legs.push(cursor);
    return legs.reverse();
}

