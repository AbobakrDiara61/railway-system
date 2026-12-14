import test from 'node:test';
import assert from 'node:assert/strict';

import { buildTimetable } from '../src/services/routing/timetable.js';
import { paretoSearch, pickBest, weightedCost } from '../src/services/routing/paretoRaptor.js';
import { buildTimeExpandedGraph, runTimeExpandedDijkstra } from '../src/services/routing/timeExpandedDijkstra.js';
import { PRIORITY_WEIGHTS } from '../src/config/routePlanner.config.js';
import { dijkstraTrace } from '../src/services/routing/dijkstraTrace.js';

/** Seeded random timetable: `stations` stations, `trips` point-to-point trips over two days. */
function randomTimetable(seed, stations = 8, trips = 90) {
    let a = seed;
    const rand = () => {
        a = (a * 1103515245 + 12345) % 2147483648;
        return a / 2147483648;
    };
    const journeys = [];
    for (let id = 1; id <= trips; id++) {
        const from = 1 + Math.floor(rand() * stations);
        let to = 1 + Math.floor(rand() * stations);
        if (to === from) to = (to % stations) + 1;
        const dep = new Date(2027, 2, 1 + Math.floor(rand() * 2), 5 + Math.floor(rand() * 16), Math.floor(rand() * 12) * 5);
        const ride = 30 + Math.floor(rand() * 300);
        journeys.push({
            journey_id: id,
            train_id: id,
            route_id: from * 100 + to,
            origin_station_id: from,
            destination_station_id: to,
            origin_city: `C${from}`,
            destination_city: `C${to}`,
            distance_km: 40 + Math.floor(rand() * 500),
            departure_date_time: dep,
            arrival_date_time: new Date(dep.getTime() + ride * 60_000),
        });
    }
    const delays = new Map(journeys.map((j) => [j.journey_id, Math.round(rand() * 400) / 10]));
    return { journeys, delays, stations };
}

const WEIGHTINGS = [
    PRIORITY_WEIGHTS.fastest,
    PRIORITY_WEIGHTS.cheapest,
    PRIORITY_WEIGHTS.safest,
    { time: 1, price: 0, delay: 0, transfer: 0 },
    { time: 0, price: 1, delay: 0, transfer: 0 },
    { time: 0, price: 0, delay: 1, transfer: 0 },
    { time: 0.3, price: 1.7, delay: 4.2, transfer: 50 },
];

test('UT-RAP-01 [B2B] Pareto search gives the same best cost as Time-Expanded Dijkstra for every weighting', () => {
    let compared = 0;
    let found = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const { journeys, delays, stations } = randomTimetable(seed);
        const timetable = buildTimetable(journeys, delays);
        for (let origin = 1; origin <= stations; origin++) {
            const graph = buildTimeExpandedGraph({ journeys, delaysByJourneyId: delays, originStationId: origin, date: '2027-03-01' });
            for (let destination = 1; destination <= stations; destination++) {
                if (origin === destination) continue;
                const { options } = paretoSearch({ timetable, originStationId: origin, destinationStationId: destination, date: '2027-03-01' });
                for (const weights of WEIGHTINGS) {
                    const dijkstra = runTimeExpandedDijkstra({ graph, destinationStationId: destination, weights });
                    const pick = pickBest(options, weights);
                    assert.equal(Boolean(pick), dijkstra.found, `seed ${seed} ${origin}->${destination}`);
                    if (pick) {
                        assert.ok(Math.abs(pick.cost - dijkstra.cost) < 0.006, `seed ${seed} ${origin}->${destination}: ${pick.cost} vs ${dijkstra.cost}`);
                        found++;
                    }
                    compared++;
                }
            }
        }
    }
    assert.ok(found > compared / 4, `enough queries had a route (${found}/${compared})`);
});

test('UT-RAP-02 No option in the Pareto set is beaten on all four criteria by another', () => {
    const { journeys, delays } = randomTimetable(42, 6, 140);
    const timetable = buildTimetable(journeys, delays);
    let largest = 0;
    for (let destination = 2; destination <= 6; destination++) {
        const { options } = paretoSearch({ timetable, originStationId: 1, destinationStationId: destination });
        largest = Math.max(largest, options.length);
        for (const a of options) {
            for (const b of options) {
                if (a === b) continue;
                const beats = b.time <= a.time && b.price <= a.price && b.delay <= a.delay && b.transfers <= a.transfers;
                assert.equal(beats, false);
            }
        }
    }
    assert.ok(largest > 1, 'some destination has a real trade-off to check');
});

test('UT-RAP-03 Changes of train respect the wait window, the transfer limit and the no-U-turn rule', () => {
    const { journeys, delays } = randomTimetable(7, 5, 160);
    const timetable = buildTimetable(journeys, delays);
    for (let destination = 2; destination <= 5; destination++) {
        const { options } = paretoSearch({ timetable, originStationId: 1, destinationStationId: destination, maxTransfers: 1 });
        for (const option of options) {
            assert.ok(option.transfers <= 1);
            for (let leg = option; leg.parent; leg = leg.parent) {
                assert.equal(leg.trip.origin_station_id, leg.parent.trip.destination_station_id);
                assert.ok(leg.waitMinutes >= 15 && leg.waitMinutes <= 240);
                assert.notEqual(leg.trip.destination_station_id, leg.parent.trip.origin_station_id);
            }
        }
    }
});

test('UT-RAP-04 Target pruning changes the work, not the answer', () => {
    const { journeys, delays } = randomTimetable(3, 7, 200);
    const timetable = buildTimetable(journeys, delays);
    const key = (o) => `${o.time}|${o.price.toFixed(2)}|${o.delay.toFixed(1)}|${o.transfers}`;
    for (let destination = 2; destination <= 7; destination++) {
        const pruned = paretoSearch({ timetable, originStationId: 1, destinationStationId: destination });
        const full = paretoSearch({ timetable, originStationId: 1, destinationStationId: destination, targetPruning: false });
        assert.deepEqual(pruned.options.map(key).sort(), full.options.map(key).sort());
        assert.ok(pruned.stats.labelsCreated <= full.stats.labelsCreated);
    }
});

test('UT-RAP-05 weightedCost scores the four criteria linearly', () => {
    assert.equal(weightedCost({ time: 100, price: 50, delay: 10, transfers: 1 }, { time: 1, price: 2, delay: 3, transfer: 4 }), 234);
});

const station = (id) => ({ station_id: id, station_name: `S${id}`, city: `C${id}` });

test('UT-RAP-06 [B2B] The replay Dijkstra stops at the same best score as McRAPTOR, and ends on its route', () => {
    let found = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const { journeys, delays, stations } = randomTimetable(seed);
        const timetable = buildTimetable(journeys, delays);
        for (let origin = 1; origin <= stations; origin++) {
            for (let destination = 1; destination <= stations; destination++) {
                if (origin === destination) continue;
                const { options } = paretoSearch({ timetable, originStationId: origin, destinationStationId: destination, date: '2027-03-01' });
                for (const weights of WEIGHTINGS) {
                    const pick = pickBest(options, weights);
                    const trace = dijkstraTrace({
                        timetable, origin: station(origin), destination: station(destination), date: '2027-03-01',
                        weights, option: pick?.option ?? null, maxSteps: 100000,
                    });
                    const where = `seed ${seed} ${origin}->${destination}`;
                    assert.equal(trace.bestCost === null, !pick, where);
                    if (!pick) continue;
                    found++;
                    assert.ok(Math.abs(trace.bestCost - pick.cost) < 0.006, `${where}: ${trace.bestCost} vs ${pick.cost}`);
                    const paths = trace.steps.filter((s) => s.type === 'path' && s.kind === 'ride').map((s) => s.journeyId);
                    const legs = [];
                    for (let l = pick.option; l; l = l.parent) legs.unshift(l.trip.journey_id);
                    assert.deepEqual(paths, legs, where);
                }
            }
        }
    }
    assert.ok(found > 500, `enough queries had a route (${found})`);
});

test('UT-RAP-07 Every replay step explains itself, and the search stops at the destination', () => {
    const { journeys, delays } = randomTimetable(7);
    const timetable = buildTimetable(journeys, delays);
    const { options } = paretoSearch({ timetable, originStationId: 1, destinationStationId: 5, date: '2027-03-01' });
    const pick = pickBest(options, PRIORITY_WEIGHTS.cheapest);
    assert.ok(pick, 'the sample query has a route');
    const trace = dijkstraTrace({
        timetable, origin: station(1), destination: station(5), date: '2027-03-01',
        weights: PRIORITY_WEIGHTS.cheapest, option: pick.option,
    });
    assert.equal(trace.algorithm, 'dijkstra');
    assert.ok(trace.steps.every((s) => typeof s.text === 'string' && s.text.length > 0 && Number.isInteger(s.queueSize)));
    const visits = trace.steps.filter((s) => s.type === 'visit');
    assert.equal(visits[0].nodeId, 'START');
    assert.match(visits.at(-1).text, /best route/);
    assert.equal(visits.at(-1).stationId, 5);
    // Scores leave the queue in order: each taken entry scores no less than the one before
    const taken = visits.slice(1).map((v) => v.cost);
    taken.forEach((c, i) => i && assert.ok(c >= taken[i - 1] - 1e-9, `step ${i}: ${c} after ${taken[i - 1]}`));
});
