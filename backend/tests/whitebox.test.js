// White-box unit tests (course: "White box testing" and "JUnit" slides).
// The test cases come from the control-flow graph (CFG) of each function, not from the
// requirements: each test follows one independent path, and the sets below are chosen
// to reach 100 % statement coverage first and then 100 % branch coverage.
// The CFGs, V(G) and the path tables are in docs/testing/WHITE_BOX_TESTING.md.
//
// node:test is our JUnit; the JUnit features from the slides map as follows:
//   @BeforeClass/@AfterClass -> before/after      @Before/@After -> beforeEach/afterEach
//   @Test(expected=...)      -> assert.throws      @Test(timeout=100) -> { timeout: 100 }
//   @Ignore                  -> { skip: 'reason' } Mockito mock/when/verify -> mock.fn / mock.method / callCount
// Coverage (our JaCoCo) is measured with c8: npm run test:coverage.
import { describe, test, before, after, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import { assertCancellable } from '../src/services/bookingRules.js';
import { assertTextFields } from '../src/utils/validate.js';
import { pricePerSeat, RATES, MIN_SEAT_PRICE } from '../src/config/pricing.js';
import { createRoutePlannerController } from '../src/controllers/routePlanner.controller.js';

const NOW = new Date('2026-12-13T10:00:00');
const HOUR = 60 * 60 * 1000;
const passenger = { user_id: 7, role: 'passenger' };
const admin = { user_id: 1, role: 'admin' };

// @AfterClass: the controller module opens a MySQL pool on import; these tests never use it.
after(async () => {
    await pool.end().catch(() => {});
});

// ---------------------------------------------------------------------------------------
// 1. assertCancellable (backend/src/services/bookingRules.js:52-60), FR-11 / UO-10.
//    CFG: 13 nodes, 20 edges, 8 simple predicates -> V(G) = 20 - 13 + 2 = 8 + 1 = 9.
// ---------------------------------------------------------------------------------------
describe('assertCancellable — statement set', () => {
    let booking;

    // @Before: a fresh booking for every test, and a fixed clock for the default `now`.
    beforeEach(() => {
        booking = { booking_id: 50, user_id: passenger.user_id, status: 'confirmed' };
        mock.timers.enable({ apis: ['Date'], now: NOW });
    });
    // @After: give the real clock back.
    afterEach(() => mock.timers.reset());

    test('WB-C1 path 1-2-3-4-5-7-9-10-11-12-13: no `now` given (mocked clock), owner, train left 1 h ago → 400', () => {
        const departure = new Date(NOW.getTime() - HOUR);
        assert.throws(
            () => assertCancellable({ booking, user: passenger, departure }),
            { statusCode: 400, message: 'Cannot cancel a completed journey' },
        );
    });

    test('WB-C2 path 1-3-6-13: booking not found → 404', () => {
        assert.throws(
            () => assertCancellable({ booking: null, user: passenger, departure: null, now: NOW }),
            { statusCode: 404, message: 'Booking not found' },
        );
    });

    test('WB-C3 path 1-3-4-5-7-8-13: owner, booking already cancelled → 400', () => {
        booking.status = 'cancelled';
        assert.throws(
            () => assertCancellable({ booking, user: passenger, departure: null, now: NOW }),
            { statusCode: 400, message: 'Booking is already cancelled' },
        );
    });
});

describe('assertCancellable — branch set: adds the edges the first set misses', () => {
    const active = (extra = {}) => ({ booking_id: 51, user_id: passenger.user_id, status: 'confirmed', ...extra });

    test('WB-C4 path 1-3-4-5-6-13 (edge 5→6): a passenger cancels someone else\'s booking → 404', () => {
        assert.throws(
            () => assertCancellable({ booking: active({ user_id: 99 }), user: passenger, departure: null, now: NOW }),
            { statusCode: 404, message: 'Booking not found' },
        );
    });

    test('WB-C5 path 1-3-4-7-9-13 (edges 4→7, 9→13): an admin cancels a journey that already left → allowed', () => {
        const departure = new Date(NOW.getTime() - HOUR);
        assert.doesNotThrow(() => assertCancellable({ booking: active({ user_id: 99 }), user: admin, departure, now: NOW }));
    });

    test('WB-C6 path 1-3-4-5-7-9-10-13 (edge 10→13): owner, departure unknown → allowed', () => {
        assert.doesNotThrow(() => assertCancellable({ booking: active(), user: passenger, departure: null, now: NOW }));
    });

    test('WB-C7 path 1-3-4-5-7-9-10-11-13 (edge 11→13): owner, train leaves in 1 h → allowed', () => {
        const departure = new Date(NOW.getTime() + HOUR);
        assert.doesNotThrow(() => assertCancellable({ booking: active(), user: passenger, departure, now: NOW }));
    });
});

describe('assertCancellable — remaining basis paths (9 independent paths in total)', () => {
    test('WB-C8 path 1-3-4-7-8-13: an admin cancels an already cancelled booking → 400', () => {
        const booking = { booking_id: 52, user_id: 99, status: 'cancelled' };
        assert.throws(
            () => assertCancellable({ booking, user: admin, departure: null, now: NOW }),
            { statusCode: 400, message: 'Booking is already cancelled' },
        );
    });

    test('WB-C9 path 1-3-4-5-7-9-10-11-12-13: same as WB-C1 with `now` passed in; departure equal to now → 400', () => {
        const booking = { booking_id: 53, user_id: passenger.user_id, status: 'confirmed' };
        assert.throws(
            () => assertCancellable({ booking, user: passenger, departure: NOW, now: NOW }),
            { statusCode: 400, message: 'Cannot cancel a completed journey' },
        );
    });
});

// ---------------------------------------------------------------------------------------
// 2. assertTextFields (backend/src/utils/validate.js:52-58), FR-01 / FR-05, DEF-26.
//    A loop: CFG 6 nodes, 9 edges, 4 predicates -> V(G) = 9 - 6 + 2 = 4 + 1 = 5.
//    Loop coverage: the loop body runs 0 times, once, and many times.
// ---------------------------------------------------------------------------------------
describe('assertTextFields — statement set', () => {
    test('WB-T1 path 1-2-3-4-5-6: one field holding an object → 400 (every node, 5 of 9 edges)', () => {
        assert.throws(() => assertTextFields({ address: { city: 'Giza' } }, ['address']),
            { statusCode: 400, message: 'address must be text' });
    });
});

describe('assertTextFields — branch and loop set', () => {
    test('WB-T2 loop 0 times, path 1-6: no fields to check → passes', () => {
        assert.doesNotThrow(() => assertTextFields({ address: {} }, []));
    });

    test('WB-T3 loop once, path 1-2-1-6 (edge 2→1): an empty (null) field is skipped', () => {
        assert.doesNotThrow(() => assertTextFields({ phone: null }, ['phone']));
    });

    test('WB-T4 loop once, path 1-2-3-1-6 (edge 3→1): a string is accepted', () => {
        assert.doesNotThrow(() => assertTextFields({ first_name: 'Mona' }, ['first_name']));
    });

    test('WB-T5 loop once, path 1-2-3-4-1-6 (edge 4→1): a number is accepted (phone typed as a number)', () => {
        assert.doesNotThrow(() => assertTextFields({ phone: 1012345678 }, ['phone']));
    });

    // @Test(timeout = 100): the loop must stay fast when it runs many times.
    test('WB-T6 loop many times: 3 fields pass and the 4th (an array) fails; 10 000 fields in under 100 ms', { timeout: 100 }, () => {
        const body = { first_name: 'Mona', last_name: 'Ali', phone: 1012345678, address: ['Giza'] };
        assert.throws(() => assertTextFields(body, ['first_name', 'last_name', 'phone', 'address']),
            { statusCode: 400, message: 'address must be text' });

        const many = Object.fromEntries(Array.from({ length: 10_000 }, (_, i) => [`f${i}`, `v${i}`]));
        assert.doesNotThrow(() => assertTextFields(many, Object.keys(many)));
    });
});

// ---------------------------------------------------------------------------------------
// 3. pricePerSeat (backend/src/config/pricing.js:24-28), FR-09 / NFR-S05 / Appendix B.
//    No `if`, yet 4 decisions are hidden in ?. ?? || and Math.max:
//    CFG 12 nodes, 15 edges -> V(G) = 15 - 12 + 2 = 4 + 1 = 5.
//    One test runs every statement (c8: 100 % statements) but not every branch.
// ---------------------------------------------------------------------------------------
describe('pricePerSeat — statement set', () => {
    test('WB-P1 path 1-2-3-5-6-8-9-11-12: 100 km economy → 50.00 EGP', () => {
        assert.equal(pricePerSeat(100, 'economy'), 100 * RATES.economy);
    });
});

describe('pricePerSeat — branch set', () => {
    test('WB-P2 path 1-3-4-6-8-9-11-12 (edges 1→3, 3→4, 4→6): no class given → economy rate', () => {
        assert.equal(pricePerSeat(100, undefined), 100 * RATES.economy);
    });

    test('WB-P4 path 1-2-3-5-6-7-9-10-12 (edges 6→7, 7→9, 9→10, 10→12): no distance, first class → minimum fare', () => {
        assert.equal(pricePerSeat(null, 'first'), MIN_SEAT_PRICE);
    });
});

describe('pricePerSeat — remaining basis paths (5 independent paths in total)', () => {
    test('WB-P3 path 1-2-3-4-6-8-9-11-12: unknown class "Sleeper" → economy rate', () => {
        assert.equal(pricePerSeat(100, 'Sleeper'), 100 * RATES.economy);
    });

    test('WB-P5 path 1-2-3-5-6-8-9-10-12: 10 km, class in capitals → below the floor → minimum fare', () => {
        assert.equal(pricePerSeat(10, 'ECONOMY'), MIN_SEAT_PRICE);
    });

    // @Ignore: the booking flow charges the economy rate for every class today (SRS C-09);
    // per-class pricing at booking is planned as EV-09. Remove the skip when EV-09 is built.
    test('WB-P6 booking a first-class seat charges the first-class rate (EV-09)', { skip: 'EV-09 not built yet: bookings use the economy rate (C-09)' }, () => {
        assert.equal(pricePerSeat(100, 'first'), 100 * RATES.first);
    });
});

// ---------------------------------------------------------------------------------------
// 4. Mocking (our Mockito). The route-planner controller receives its service as a
//    parameter, so the test hands it a mock instead of the database-backed planner.
//    when(...).thenReturn(...)  -> mock.fn(async () => result)
//    verify(mock, times(1))     -> fn.mock.callCount() === 1 and fn.mock.calls[0].arguments
// ---------------------------------------------------------------------------------------
describe('route-planner controller with a mocked planner', () => {
    const plannerResult = { found: true, recommendations: {}, trace: { steps: [] }, meta: {} };
    let recommendFn;
    let controller;

    // @BeforeClass: build the controller once with a mock planner.
    before(() => {
        recommendFn = mock.fn(async () => plannerResult);
        controller = createRoutePlannerController({ recommendFn });
    });
    // @Before: forget the calls of the previous test.
    beforeEach(() => recommendFn.mock.resetCalls());
    // @AfterClass: undo every mock.
    after(() => mock.restoreAll());

    const response = () => {
        const res = { status: mock.fn(function () { return this; }), json: mock.fn(function () { return this; }) };
        return res;
    };

    test('WB-M1 valid query: the planner is called once with the parsed input, the client gets 200', async () => {
        const res = response();
        await controller.recommendRoutesHandler(
            { query: { from: ' Cairo ', to: 'Aswan', priority: 'FASTEST', excludeTrainIds: '4, 7' } }, res);

        assert.equal(recommendFn.mock.callCount(), 1);
        const [input] = recommendFn.mock.calls[0].arguments;
        assert.equal(input.originInput, 'Cairo');
        assert.equal(input.priority, 'fastest');
        assert.deepEqual(input.excludeTrainIds, [4, 7]);
        assert.equal(res.status.mock.calls[0].arguments[0], 200);
        assert.equal(res.json.mock.calls[0].arguments[0].message, 'Routes found');
    });

    test('WB-M2 bad excludeTrainIds: the planner is never called (verify never), the client gets 400', async () => {
        const res = response();
        await controller.recommendRoutesHandler({ query: { from: 'Cairo', to: 'Aswan', excludeTrainIds: '4,abc' } }, res);

        assert.equal(recommendFn.mock.callCount(), 0);
        assert.equal(res.status.mock.calls[0].arguments[0], 400);
        assert.equal(res.json.mock.calls[0].arguments[0].code, 'INVALID_FILTER_IDS');
    });

    test('WB-M3 the planner fails: 500 with a generic message, and the error is logged once', async () => {
        recommendFn.mock.mockImplementationOnce(async () => { throw new Error('database is down'); });
        const logged = mock.method(console, 'error', () => {});
        const res = response();
        await controller.recommendRoutesHandler({ query: { from: 'Cairo', to: 'Aswan' } }, res);

        assert.equal(res.status.mock.calls[0].arguments[0], 500);
        assert.equal(res.json.mock.calls[0].arguments[0].code, 'INTERNAL_ERROR');
        assert.equal(logged.mock.callCount(), 1);
        logged.mock.restore();
    });
});
