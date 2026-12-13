import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import { planRoutes, MinHeap } from '../src/services/routePlanner.service.js';
import { createDelayProvider } from '../src/services/aiDelay.service.js';

after(async () => {
    await pool.end().catch(() => {}); // unit tests need no database: ignore a pool that never connected
});

// Fixed deterministic reference time (never NOW())
const REF_TIME = new Date('2026-12-10T05:00:00');

const STATIONS = [
    { station_id: 1, station_name: 'Cairo Station',      city: 'Cairo' },
    { station_id: 2, station_name: 'Tanta Station',      city: 'Tanta' },
    { station_id: 3, station_name: 'Sidi Gaber Station', city: 'Alexandria' },
    { station_id: 4, station_name: 'Minya Station',      city: 'Minya' },
    { station_id: 5, station_name: 'Asyut Station',      city: 'Asyut' },
    { station_id: 6, station_name: 'Luxor Station',      city: 'Luxor' },
    { station_id: 7, station_name: 'Aswan Station',      city: 'Aswan' },
    { station_id: 8, station_name: 'Siwa Isolated',      city: 'Siwa' },
];

function mkJourney({
    id,
    trainId = 1,
    trainNum = 'T001',
    trainType = 'express',
    trainStatus = 'active',
    routeId = 100 + id,
    routeName,
    origId,
    origCity,
    destId,
    destCity,
    distKm,
    dep,
    arr,
    status = 'scheduled',
    seats = 20,
}) {
    return {
        journey_id: id,
        train_id: trainId,
        train_number: trainNum,
        train_type: trainType,
        train_status: trainStatus,
        route_id: routeId,
        route_name: routeName || `${origCity} - ${destCity}`,
        origin_station_id: origId,
        origin_station_name: STATIONS.find((s) => s.station_id === origId)?.station_name || origCity,
        origin_city: origCity,
        destination_station_id: destId,
        destination_station_name: STATIONS.find((s) => s.station_id === destId)?.station_name || destCity,
        destination_city: destCity,
        distance_km: distKm,
        departure_date_time: dep,
        arrival_date_time: arr,
        status,
        available_seats: seats,
    };
}

function fixedDelayProvider(mapObj, source = 'model') {
    return async (journeys) => {
        const delaysByJourneyId = new Map();
        for (const j of journeys) {
            delaysByJourneyId.set(j.journey_id, mapObj[j.journey_id] ?? 5);
        }
        return { delaysByJourneyId, delaySource: source, fallbackReason: null };
    };
}

test('UT-RP-01 MinHeap pops items in ascending cost order', () => {
    const heap = new MinHeap();
    heap.push({ cost: 40 });
    heap.push({ cost: 10 });
    heap.push({ cost: 25 });
    heap.push({ cost: 5 });
    assert.deepEqual(
        [heap.pop().cost, heap.pop().cost, heap.pop().cost, heap.pop().cost],
        [5, 10, 25, 40]
    );
});

test('UT-RP-02 Direct route: selects valid scheduled direct journey and emits trace', async () => {
    const journeys = [
        mkJourney({
            id: 1,
            origId: 1, origCity: 'Cairo',
            destId: 3, destCity: 'Alexandria',
            distKm: 225,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T10:30:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Alexandria',
        priority: 'fastest',
        delayProvider: fixedDelayProvider({ 1: 8 }),
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, true);
    assert.equal(res.recommendations.fastest.segments.length, 1);
    assert.equal(res.recommendations.fastest.totals.total_time_minutes, 150);
    assert.equal(res.recommendations.fastest.totals.total_price, 112.5); // 225 * 0.50 via pricing.js
    assert.equal(res.recommendations.fastest.totals.transfers, 0);
    assert.ok(res.trace.steps.some((s) => s.type === 'visit'));
    assert.ok(res.trace.steps.some((s) => s.type === 'relax'));
    assert.ok(res.trace.steps.some((s) => s.type === 'path'));
    // Trace returned ONLY on top-level for primary priority, not duplicated on each recommendation
    assert.equal(res.recommendations.cheapest.trace, undefined);
    assert.equal(res.recommendations.safest.trace, undefined);
});

test('UT-RP-03 Route with transfer: connects Cairo -> Asyut -> Aswan with valid >=15m wait', async () => {
    const journeys = [
        mkJourney({
            id: 10, trainId: 4, trainNum: 'T004',
            origId: 1, origCity: 'Cairo',
            destId: 5, destCity: 'Asyut',
            distKm: 380,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T12:00:00',
        }),
        mkJourney({
            id: 11, trainId: 6, trainNum: 'T006',
            origId: 5, origCity: 'Asyut',
            destId: 7, destCity: 'Aswan',
            distKm: 520,
            dep: '2026-12-10T12:30:00',
            arr: '2026-12-10T17:30:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Aswan',
        delayProvider: fixedDelayProvider({ 10: 10, 11: 12 }),
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, true);
    const fastest = res.recommendations.fastest;
    assert.equal(fastest.segments.length, 2);
    assert.equal(fastest.totals.transfers, 1);
    assert.equal(fastest.totals.wait_time_minutes, 30);
    assert.equal(fastest.totals.total_time_minutes, 570); // 240 + 30 + 300
    assert.equal(fastest.totals.total_price, 450); // 190 + 260
});

test('UT-RP-04 Impossible & tight connections (<15m or departing before arrival) are rejected', async () => {
    const journeys = [
        mkJourney({
            id: 20,
            origId: 1, origCity: 'Cairo',
            destId: 2, destCity: 'Tanta',
            distKm: 90,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T09:00:00',
        }),
        // Departs before arrival (impossible)
        mkJourney({
            id: 21,
            origId: 2, origCity: 'Tanta',
            destId: 3, destCity: 'Alexandria',
            distKm: 135,
            dep: '2026-12-10T08:50:00',
            arr: '2026-12-10T10:00:00',
        }),
        // 10 min transfer (< 15 min MIN_TRANSFER_MINUTES -> rejected)
        mkJourney({
            id: 22,
            origId: 2, origCity: 'Tanta',
            destId: 3, destCity: 'Alexandria',
            distKm: 135,
            dep: '2026-12-10T09:10:00',
            arr: '2026-12-10T10:20:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Alexandria',
        delayProvider: fixedDelayProvider({}),
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, false);
    assert.equal(res.recommendations.fastest.found, false);
});

test('UT-RP-05 No route found returns found: false cleanly', async () => {
    const journeys = [
        mkJourney({
            id: 30,
            origId: 1, origCity: 'Cairo',
            destId: 3, destCity: 'Alexandria',
            distKm: 225,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T10:30:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Siwa',
        delayProvider: fixedDelayProvider({}),
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, false);
    assert.equal(res.recommendations.fastest.found, false);
});

test('UT-RP-06 Cancelled, maintenance-train, full-seat, and excluded journeys are ignored', async () => {
    const journeys = [
        // Excluded via excludeJourneyIds (simulating Live Replan)
        mkJourney({
            id: 40, trainId: 1,
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T14:30:00',
        }),
        // Train in maintenance -> must be excluded automatically
        mkJourney({
            id: 41, trainId: 2, trainStatus: 'maintenance',
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T09:00:00',
            arr: '2026-12-10T15:30:00',
        }),
        // Cancelled journey -> excluded
        mkJourney({
            id: 42, trainId: 3, status: 'cancelled',
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T10:00:00',
            arr: '2026-12-10T16:30:00',
        }),
        // Zero seats -> excluded
        mkJourney({
            id: 43, trainId: 4, seats: 0,
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T11:00:00',
            arr: '2026-12-10T17:30:00',
        }),
        // Valid fallback alternative
        mkJourney({
            id: 44, trainId: 6,
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T12:00:00',
            arr: '2026-12-10T19:00:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Luxor',
        excludeJourneyIds: [40],
        delayProvider: fixedDelayProvider({ 44: 15 }),
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, true);
    assert.equal(res.recommendations.fastest.segments[0].journey_id, 44);
});

test('UT-RP-07 Fastest, cheapest, and safest produce genuinely different routes', async () => {
    const journeys = [
        // 08:00 Express Direct: 390 min, 350 EGP, high rush-hour delay (52 min) -> FASTEST
        mkJourney({
            id: 50, trainId: 1,
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T14:30:00',
        }),
        // Transfer via Minya: 465 min, 335 EGP, delay 65 min -> CHEAPEST
        mkJourney({
            id: 51, trainId: 4,
            origId: 1, origCity: 'Cairo',
            destId: 4, destCity: 'Minya',
            distKm: 245,
            dep: '2026-12-10T07:00:00',
            arr: '2026-12-10T09:30:00',
        }),
        mkJourney({
            id: 52, trainId: 6,
            origId: 4, origCity: 'Minya',
            destId: 6, destCity: 'Luxor',
            distKm: 425,
            dep: '2026-12-10T10:00:00',
            arr: '2026-12-10T14:45:00',
        }),
        // 12:00 Off-peak Direct: 420 min, 350 EGP, low delay (22 min), 0 transfers -> SAFEST
        mkJourney({
            id: 53, trainId: 6,
            origId: 1, origCity: 'Cairo',
            destId: 6, destCity: 'Luxor',
            distKm: 700,
            dep: '2026-12-10T12:00:00',
            arr: '2026-12-10T19:00:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Luxor',
        priority: 'fastest',
        delayProvider: fixedDelayProvider({ 50: 52, 51: 30, 52: 35, 53: 22 }),
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, true);
    assert.deepEqual(
        res.recommendations.fastest.segments.map((s) => s.journey_id),
        [50]
    );
    assert.deepEqual(
        res.recommendations.cheapest.segments.map((s) => s.journey_id),
        [51, 52]
    );
    assert.deepEqual(
        res.recommendations.safest.segments.map((s) => s.journey_id),
        [53]
    );
});

test('UT-RP-08 Fallback delay provider activates cleanly when Python AI service is unreachable', async () => {
    const provider = createDelayProvider({
        aiUrl: 'http://127.0.0.1:59999',
        timeoutMs: 200,
        fetchFn: async () => {
            throw new Error('ECONNREFUSED');
        },
        queryFn: async (sql) => {
            if (sql.includes('rush_bucket')) {
                return [[
                    { route_id: 101, rush_bucket: 'rush', avg_delay: 42.5 },
                    { route_id: 101, rush_bucket: 'off_peak', avg_delay: 19.0 },
                ]];
            }
            return [[{ route_id: 101, avg_delay: 30.0 }]];
        },
    });

    const journeys = [
        mkJourney({
            id: 60, routeId: 101,
            origId: 1, origCity: 'Cairo',
            destId: 3, destCity: 'Alexandria',
            distKm: 225,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T10:30:00',
        }),
    ];

    const res = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Alexandria',
        delayProvider: provider.getBatchExpectedDelays,
        referenceTime: REF_TIME,
    });

    assert.equal(res.found, true);
    assert.equal(res.delaySource, 'historical_average');
    assert.equal(res.recommendations.fastest.segments[0].expected_delay, 42.5);
    assert.match(res.fallbackReason, /ECONNREFUSED/);
});

test('UT-RP-09 Validation errors & trace cap are enforced cleanly', async () => {
    const journeys = [
        mkJourney({
            id: 70,
            origId: 1, origCity: 'Cairo',
            destId: 3, destCity: 'Alexandria',
            distKm: 225,
            dep: '2026-12-10T08:00:00',
            arr: '2026-12-10T10:30:00',
        }),
    ];

    await assert.rejects(
        () =>
            planRoutes({
                stations: STATIONS,
                journeys,
                originInput: 'Cairo',
                destinationInput: 'Cairo',
                referenceTime: REF_TIME,
            }),
        (err) => err.statusCode === 400 && err.code === 'SAME_STATION'
    );

    await assert.rejects(
        () =>
            planRoutes({
                stations: STATIONS,
                journeys,
                originInput: 'Cairo',
                destinationInput: 'MarsStation',
                referenceTime: REF_TIME,
            }),
        (err) => err.statusCode === 400 && err.code === 'UNKNOWN_STATION'
    );

    await assert.rejects(
        () =>
            planRoutes({
                stations: STATIONS,
                journeys,
                originInput: 'Cairo',
                destinationInput: 'Alexandria',
                date: '2026-12-01',
                referenceTime: REF_TIME,
            }),
        (err) => err.statusCode === 400 && err.code === 'PAST_DATE'
    );

    const capped = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Alexandria',
        maxTraceSteps: 2,
        delayProvider: fixedDelayProvider({ 70: 5 }),
        referenceTime: REF_TIME,
    });
    assert.ok(capped.trace.steps.length <= 2);
    assert.equal(capped.trace.truncated, true);
    // The room that is left is spent on the final route, not on the exploration
    assert.equal(capped.trace.steps[capped.trace.steps.length - 1].type, "path");
});

test("UT-RP-10 A trace that ran out of room still ends with the final route", async () => {
    // Three Cairo -> Luxor trains and a connection make the exploration long
    const journeys = [
        mkDirect(90, "2026-12-10T08:00:00", "2026-12-10T14:30:00"),
        mkDirect(91, "2026-12-10T09:00:00", "2026-12-10T15:30:00"),
        mkJourney({ id: 92, origId: 1, origCity: "Cairo", destId: 4, destCity: "Minya", distKm: 245, dep: "2026-12-10T07:00:00", arr: "2026-12-10T09:30:00" }),
        mkJourney({ id: 93, origId: 4, origCity: "Minya", destId: 6, destCity: "Luxor", distKm: 425, dep: "2026-12-10T10:00:00", arr: "2026-12-10T14:45:00" }),
        mkDirect(94, "2026-12-10T10:00:00", "2026-12-10T17:00:00"),
    ];
    const limited = await planRoutes({
        stations: STATIONS,
        journeys,
        originInput: "Cairo",
        destinationInput: "Luxor",
        maxTraceSteps: 9,
        delayProvider: fixedDelayProvider({}),
        referenceTime: REF_TIME,
    });

    assert.equal(limited.trace.truncated, true);
    assert.ok(limited.trace.steps.length <= 9);
    const types = limited.trace.steps.map((s) => s.type);
    const firstPath = types.indexOf("path");
    assert.ok(firstPath > 0, "the exploration comes first");
    assert.ok(types.slice(firstPath).every((t) => t === "path"), "nothing but final-route steps follow");
    const route = limited.recommendations.fastest;
    assert.deepEqual(
        limited.trace.steps.slice(firstPath).map((s) => s.journeyId),
        route.segments.map((s) => s.journey_id)
    );
});

test("UT-RP-11 An impossible calendar date is refused like a badly formatted one", async () => {
    await assert.rejects(
        () =>
            planRoutes({
                stations: STATIONS,
                journeys: [],
                originInput: "Cairo",
                destinationInput: "Alexandria",
                date: "2026-13-45",
                referenceTime: REF_TIME,
            }),
        (err) => err.statusCode === 400 && err.code === "INVALID_DATE"
    );
});

// Cairo -> Luxor direct trains of equal distance (so equal fare), used by the explanation tests
const mkDirect = (id, dep, arr, distKm = 700) =>
    mkJourney({ id, origId: 1, origCity: 'Cairo', destId: 6, destCity: 'Luxor', distKm, dep, arr });

const planLuxor = (journeys, delays = {}) =>
    planRoutes({
        stations: STATIONS,
        journeys,
        originInput: 'Cairo',
        destinationInput: 'Luxor',
        delayProvider: fixedDelayProvider(delays),
        referenceTime: REF_TIME,
    });

test('UT-RP-12 Explanations state when priorities share a route and nothing beats it', async () => {
    const res = await planLuxor([mkDirect(80, '2026-12-10T08:00:00', '2026-12-10T14:30:00')]);
    const { fastest, cheapest, safest } = res.recommendations;

    assert.match(fastest.explanation, /Same route as the cheapest and safest options\./);
    assert.match(fastest.explanation, /No faster alternative exists/);
    assert.match(cheapest.explanation, /Same route as the fastest and safest options\./);
    assert.match(cheapest.explanation, /No cheaper alternative exists/);
    assert.match(safest.explanation, /Same route as the fastest and cheapest options\./);
});

test('UT-RP-13 Explanations recognise the same itinerary on a different date', async () => {
    // The same 08:00 train on two days: the first day is 10 minutes quicker, the second
    // has far less delay, so cheapest (time breaks the fare tie) and safest pick different days.
    // (Were the second day better on everything, the first would be no option at all.)
    const res = await planLuxor(
        [
            mkDirect(81, '2026-12-10T08:00:00', '2026-12-10T14:30:00'),
            { ...mkDirect(82, '2026-12-11T08:00:00', '2026-12-11T14:40:00'), route_id: 181 },
        ],
        { 81: 40, 82: 5 }
    );

    assert.notEqual(
        res.recommendations.safest.segments[0].journey_id,
        res.recommendations.cheapest.segments[0].journey_id
    );
    assert.match(res.recommendations.safest.explanation, /option(s)?, on a different date\./);
});

test('UT-RP-14 No "no cheaper alternative" claim when a cheaper route exists but was not selected', async () => {
    const journeys = [
        mkDirect(83, '2026-12-10T08:00:00', '2026-12-10T14:00:00'),
        // EGP 1 cheaper but far slower: weighted cheapest still picks #83
        mkDirect(84, '2026-12-10T09:00:00', '2026-12-11T05:00:00', 698),
    ];
    const res = await planLuxor(journeys);

    assert.equal(res.recommendations.cheapest.segments[0].journey_id, 83);
    assert.doesNotMatch(res.recommendations.cheapest.explanation, /No cheaper alternative/);
    assert.match(res.recommendations.fastest.explanation, /No faster alternative exists/);
});

test('UT-RP-15 delayed trains are still routable; trains in maintenance are not', async () => {
    const plan = (trainStatus) => planRoutes({
        stations: STATIONS,
        journeys: [mkJourney({
            id: 1, trainStatus, origId: 1, origCity: 'Cairo', destId: 3, destCity: 'Alexandria',
            distKm: 208, dep: '2026-12-10T08:00:00', arr: '2026-12-10T10:30:00',
        })],
        originInput: 'Cairo',
        destinationInput: 'Alexandria',
        priority: 'fastest',
        delayProvider: fixedDelayProvider({}),
        referenceTime: REF_TIME,
    });

    assert.equal((await plan('delayed')).found, true);
    assert.equal((await plan('maintenance')).found, false);
});
