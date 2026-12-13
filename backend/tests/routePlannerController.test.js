import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import { createRoutePlannerController } from '../src/controllers/routePlanner.controller.js';
import { planRoutes, getDelayHeatmap } from '../src/services/routePlanner.service.js';

after(async () => {
    await pool.end().catch(() => {}); // unit tests need no database: ignore a pool that never connected
});

const REF_TIME = new Date('2026-12-10T05:00:00');

const FIXTURE_STATIONS = [
    { station_id: 1, station_name: 'Cairo Station', city: 'Cairo' },
    { station_id: 5, station_name: 'Asyut Station', city: 'Asyut' },
    { station_id: 7, station_name: 'Aswan Station', city: 'Aswan' },
];

const FIXTURE_ROUTES = [
    {
        route_id: 1,
        route_name: 'Cairo - Aswan',
        origin_station: 'Cairo Station',
        origin_city: 'Cairo',
        destination_station: 'Aswan Station',
        destination_city: 'Aswan',
        distance_km: 900,
    },
    {
        route_id: 2,
        route_name: 'Cairo - Asyut',
        origin_station: 'Cairo Station',
        origin_city: 'Cairo',
        destination_station: 'Asyut Station',
        destination_city: 'Asyut',
        distance_km: 380,
    },
];

const FIXTURE_JOURNEYS = [
    {
        journey_id: 101,
        train_id: 5,
        train_number: 'T005',
        train_type: 'normal',
        train_status: 'active',
        route_id: 1,
        route_name: 'Cairo - Aswan',
        origin_station_id: 1,
        origin_station_name: 'Cairo Station',
        origin_city: 'Cairo',
        destination_station_id: 7,
        destination_station_name: 'Aswan Station',
        destination_city: 'Aswan',
        distance_km: 900,
        departure_date_time: '2026-12-10T07:00:00',
        arrival_date_time: '2026-12-10T19:30:00',
        status: 'scheduled',
        available_seats: 20,
    },
    {
        journey_id: 102,
        train_id: 4,
        train_number: 'T004',
        train_type: 'express',
        train_status: 'active',
        route_id: 2,
        route_name: 'Cairo - Asyut',
        origin_station_id: 1,
        origin_station_name: 'Cairo Station',
        origin_city: 'Cairo',
        destination_station_id: 5,
        destination_station_name: 'Asyut Station',
        destination_city: 'Asyut',
        distance_km: 380,
        departure_date_time: '2026-12-10T08:00:00',
        arrival_date_time: '2026-12-10T12:00:00',
        status: 'scheduled',
        available_seats: 20,
    },
    {
        journey_id: 103,
        train_id: 6,
        train_number: 'T006',
        train_type: 'express',
        train_status: 'active',
        route_id: 3,
        route_name: 'Asyut - Aswan',
        origin_station_id: 5,
        origin_station_name: 'Asyut Station',
        origin_city: 'Asyut',
        destination_station_id: 7,
        destination_station_name: 'Aswan Station',
        destination_city: 'Aswan',
        distance_km: 520,
        departure_date_time: '2026-12-10T12:30:00',
        arrival_date_time: '2026-12-10T17:30:00',
        status: 'scheduled',
        available_seats: 20,
    },
];

function mockRes() {
    const out = { statusCode: 200, body: null };
    return {
        out,
        status(code) {
            out.statusCode = code;
            return this;
        },
        json(payload) {
            out.body = payload;
            return this;
        },
    };
}

function fixedDelayProvider(journeys) {
    const delaysByJourneyId = new Map();
    for (const j of journeys) {
        const hour = new Date(j.departure_date_time).getHours();
        delaysByJourneyId.set(j.journey_id, hour === 8 ? 25 : 12);
    }
    return Promise.resolve({ delaysByJourneyId, delaySource: 'model', fallbackReason: null });
}

function buildTestController(overrides = {}) {
    return createRoutePlannerController({
        recommendFn: (opts) =>
            planRoutes({
                stations: FIXTURE_STATIONS,
                journeys: FIXTURE_JOURNEYS,
                delayProvider: fixedDelayProvider,
                referenceTime: REF_TIME,
                ...opts,
            }),
        heatmapFn: (opts) =>
            getDelayHeatmap({
                routes: FIXTURE_ROUTES,
                delayProvider: fixedDelayProvider,
                referenceTime: REF_TIME,
                ...opts,
            }),
        aiStatusFn: async () => ({ available: false, mode: 'historical_average', fallback: 'historical_average', reason: 'ECONNREFUSED' }),
        aiModelInfoFn: async () => ({ available: true, fallback: 'historical_average', modelInfo: { model_version: 'rf-v1' } }),
        ...overrides,
    });
}

test('UT-RPC-01 recommendRoutesHandler returns 200 with meta, recommendations, and trace', async () => {
    const ctrl = buildTestController();
    const { out, status, json } = mockRes();

    await ctrl.recommendRoutesHandler(
        { query: { from: 'Cairo', to: 'Aswan', priority: 'fastest' } },
        { status, json }
    );

    assert.equal(out.statusCode, 200);
    assert.equal(out.body.success, true);
    assert.equal(out.body.found, true);
    assert.equal(out.body.delaySource, 'model');
    assert.equal(out.body.recommendations.fastest.segments.length, 2);
    assert.ok(out.body.trace.steps.length > 0);
    assert.equal(out.body.meta.stationCount, 3);
    assert.equal(out.body.meta.candidateJourneyCount, 3);
});

test('UT-RPC-02 recommendRoutesHandler parses excludeTrainIds and replans cleanly', async () => {
    const ctrl = buildTestController();
    const { out, status, json } = mockRes();

    // Exclude train 4 (Cairo -> Asyut leg), forcing fallback to direct train 5
    await ctrl.recommendRoutesHandler(
        { query: { from: 'Cairo', to: 'Aswan', excludeTrainIds: '4' } },
        { status, json }
    );

    assert.equal(out.statusCode, 200);
    assert.equal(out.body.recommendations.fastest.segments.length, 1);
    assert.equal(out.body.recommendations.fastest.segments[0].journey_id, 101);
    assert.deepEqual(out.body.meta.excludedTrainIds, [4]);
});

test('UT-RPC-03 recommendRoutesHandler supports custom weights (time, price, delay, transfers)', async () => {
    const ctrl = buildTestController();
    const { out, status, json } = mockRes();

    await ctrl.recommendRoutesHandler(
        { query: { from: 'Cairo', to: 'Aswan', time: '0.1', price: '0', delay: '3', transfers: '50' } },
        { status, json }
    );

    assert.equal(out.statusCode, 200);
    assert.equal(out.body.selectedPriority, 'custom');
    assert.equal(out.body.recommendations.custom.found, true);
    assert.equal(out.body.recommendations.custom.segments[0].journey_id, 101);
});

test('UT-RPC-04 recommendRoutesHandler rejects invalid query params with clear 400 error codes', async () => {
    const ctrl = buildTestController();

    const cases = [
        { query: { from: 'Cairo' }, code: 'MISSING_PARAMS' },
        { query: { from: 'Cairo', to: 'Cairo' }, code: 'SAME_STATION' },
        { query: { from: 'Cairo', to: 'Nowhere' }, code: 'UNKNOWN_STATION' },
        { query: { from: 'Cairo', to: 'Aswan', priority: 'luxurious' }, code: 'INVALID_PRIORITY' },
        { query: { from: 'Cairo', to: 'Aswan', date: '2026-12-01' }, code: 'PAST_DATE' },
        { query: { from: 'Cairo', to: 'Aswan', time: '-5' }, code: 'INVALID_WEIGHTS' },
        { query: { from: 'Cairo', to: 'Aswan', excludeTrainIds: '4; DROP TABLE' }, code: 'INVALID_FILTER_IDS' },
    ];

    for (const tc of cases) {
        const { out, status, json } = mockRes();
        await ctrl.recommendRoutesHandler({ query: tc.query }, { status, json });
        assert.equal(out.statusCode, 400, `Expected 400 for ${tc.code}`);
        assert.equal(out.body.success, false);
        assert.equal(out.body.code, tc.code);
    }
});

test('UT-RPC-05 getDelayHeatmapHandler returns predicted delays for given hour and month', async () => {
    const ctrl = buildTestController();
    const { out, status, json } = mockRes();

    await ctrl.getDelayHeatmapHandler({ query: { hour: '8', month: '7' } }, { status, json });

    assert.equal(out.statusCode, 200);
    assert.equal(out.body.success, true);
    assert.equal(out.body.hour, 8);
    assert.equal(out.body.month, 7);
    assert.equal(out.body.delaySource, 'model');
    assert.equal(out.body.routes.length, 2);
    assert.equal(out.body.routes[0].expected_delay_minutes, 25);

    const bad = mockRes();
    await ctrl.getDelayHeatmapHandler({ query: { hour: '99' } }, { status: bad.status, json: bad.json });
    assert.equal(bad.out.statusCode, 400);
    assert.equal(bad.out.body.code, 'INVALID_HOUR');
});

test('UT-RPC-06 getAiStatusHandler returns 200 fallback payload when Python service is down', async () => {
    const ctrl = buildTestController({
        aiStatusFn: async () => {
            throw new Error('connect ECONNREFUSED');
        },
    });
    const { out, status, json } = mockRes();

    await ctrl.getAiStatusHandler({}, { status, json });

    assert.equal(out.statusCode, 200);
    assert.equal(out.body.success, true);
    assert.equal(out.body.available, false);
    assert.equal(out.body.fallback, 'historical_average');
});
