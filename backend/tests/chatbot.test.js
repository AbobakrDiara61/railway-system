import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import { createStationMatcher, parseDate, parseHour, parseMessage } from '../src/services/chatbot/nlu.js';
import { createChatbotService } from '../src/services/chatbot/chatbot.service.js';
import { createChatbotController } from '../src/controllers/chatbot.controller.js';
import { TOOLS } from '../src/services/chatbot/tools.js';
import { badRequest } from '../src/utils/httpError.js';

// The assistant is tested with injected data, so nothing here touches the database.
after(async () => {
    await pool.end().catch(() => {}); // unit tests need no database: ignore a pool that never connected
});

// ── fake application data ──────────────────────────────────────────────────

const STATIONS = [
    { station_id: 1, station_name: 'Cairo Station', city: 'Cairo' },
    { station_id: 4, station_name: 'Sidi Gaber Station', city: 'Alexandria' },
    { station_id: 6, station_name: 'Beni Suef Station', city: 'Beni Suef' },
    { station_id: 10, station_name: 'Luxor Station', city: 'Luxor' },
    { station_id: 11, station_name: 'Aswan Station', city: 'Aswan' },
];

const segment = (from, to, train, dep, arr, price, delay = 20, wait = 0) => ({
    from_city: from, to_city: to, train_number: train, departure: dep, arrival: arr,
    price, wait_before_minutes: wait, expected_delay: delay,
});
const option = (priority, segments, time, price, delay, transfers) => ({
    found: true,
    priority,
    explanation: `Selected for ${priority}: ${time} minutes, EGP ${price}.`,
    segments,
    totals: { total_time_minutes: time, total_price: price, expected_delay_minutes: delay, transfers },
});

const plan = (from, to, date) => ({
    origin: { city: from, station_id: STATIONS.find((s) => s.city === from).station_id },
    destination: { city: to, station_id: STATIONS.find((s) => s.city === to).station_id },
    date,
    delaySource: 'historical_average',
    recommendations: {
        fastest: option('fastest', [segment(from, 'Luxor', 'T001', '2026-12-12T08:00:00', '2026-12-12T14:30:00', 350, 54.7), segment('Luxor', to, 'T004', '2026-12-12T14:45:00', '2026-12-12T17:10:00', 107.5, 24.3, 15)], 550, 457.5, 79, 1),
        cheapest: option('cheapest', [segment(from, 'Minya', 'T004', '2026-12-12T07:20:00', '2026-12-12T09:40:00', 122.5)], 590, 442.5, 109.6, 2),
        safest: option('safest', [segment(from, to, 'T005', '2026-12-12T07:00:00', '2026-12-12T19:30:00', 450, 58.6)], 750, 450, 58.6, 0),
    },
});

const DEPARTURES = [
    { journey_id: 521, status: 'scheduled', departure_date_time: '2026-12-12T08:00:00', arrival_date_time: '2026-12-12T14:30:00', train_number: 'T001', train_type: 'express', available_seats: 20 },
    { journey_id: 530, status: 'cancelled', departure_date_time: '2026-12-12T12:00:00', arrival_date_time: '2026-12-12T19:00:00', train_number: 'T006', train_type: 'express', available_seats: 0 },
    // still 'scheduled' in the timetable, but it has left
    { journey_id: 531, status: 'scheduled', has_departed: true, departure_date_time: '2026-12-12T05:30:00', arrival_date_time: '2026-12-12T07:30:00', train_number: 'T008', train_type: 'express', available_seats: 20 },
];

const booking = (id, departure, extra = {}) => ({
    booking_id: id,
    origin: 'Cairo',
    destination: 'Luxor',
    departure_date_time: departure,
    arrival_date_time: departure,
    train_number: 'T001',
    seats: '1A',
    valid_tickets: 1,
    tickets: 1,
    total_amount: '50.00',
    booking_status: 'pending',
    journey_status: 'scheduled',
    expected_delay_minutes: 45,
    ...extra,
});

const BOOKINGS = {
    1: [booking(12, '2026-12-13T08:00:00'), booking(9, '2026-01-05T08:00:00', { booking_status: 'cancelled', seats: null })],
    2: [booking(99, '2026-12-14T08:00:00', { journey_status: 'cancelled', expected_delay_minutes: 0 })],
};

const makeService = ({ tools = TOOLS, now = () => new Date('2026-12-11T21:00:00') } = {}) => {
    const calls = [];
    const data = {
        stations: async () => STATIONS,
        planRoute: async (options) => {
            calls.push(['planRoute', options]);
            return plan(options.from, options.to, options.date);
        },
        departures: async (options) => {
            calls.push(['departures', options]);
            return options.fromId === 1 && options.toId === 10 ? DEPARTURES : [];
        },
        expectedDelays: async (rows) => ({
            delaysByJourneyId: new Map(rows.map((row, i) => [row.journey_id, [54.7, 12][i % 2]])),
            delaySource: 'model',
            fallbackReason: null,
        }),
        heatmap: async ({ hour }) => ({
            hour,
            delaySource: 'historical_average',
            routes: [
                { route_name: 'Tanta - Mansoura', expected_delay_minutes: 45, severity: 'high' },
                { route_name: 'Cairo - Giza', expected_delay_minutes: 3, severity: 'low' },
            ],
        }),
        myBookings: async (userId) => ({ rows: structuredClone(BOOKINGS[userId] ?? []), delaySource: 'historical_average' }),
        overview: async () => ({
            trains: [{ status: 'active', count: 16 }, { status: 'maintenance', count: 1 }],
            journeys: [{ status: 'scheduled', count: 160 }, { status: 'cancelled', count: 3 }],
            bookings: [],
            tickets: [{ status: 'valid', count: 12 }],
            users: [{ role: 'passenger', count: 2 }],
        }),
    };
    return { calls, service: createChatbotService({ data, tools, now }) };
};

const ask = (service, message, userId = 1, role = 'passenger') =>
    service.handle({ userId, role, message });

// ── parser ─────────────────────────────────────────────────────────────────

const matchStation = createStationMatcher(STATIONS);
const NOW = new Date('2026-12-11T21:00:00');

test('UT-CHAT-01 station names match by city, station name and common spellings', () => {
    const cities = (text) => matchStation(text.toLowerCase()).map((m) => m.station.city);
    assert.deepEqual(cities('routes from sidi gaber to bani-suef'), ['Alexandria', 'Beni Suef']);
    assert.deepEqual(cities('from alex to aswan'), ['Alexandria', 'Aswan']);
    assert.deepEqual(cities('cairo station to aswan'), ['Cairo', 'Aswan']);
    // "alex" does not match inside "alexandria"
    assert.deepEqual(cities('alexandria'), ['Alexandria']);
    assert.deepEqual(cities('no stations here'), []);
});

test('UT-CHAT-02 dates, priorities and hours are read from plain phrases', () => {
    assert.equal(parseDate('tomorrow', NOW), '2026-12-12');
    assert.equal(parseDate('on 2026-12-14', NOW), '2026-12-14');
    assert.equal(parseDate('next week', NOW), '2026-12-18');
    assert.equal(parseDate('monday', NOW), '2026-12-14'); // the next Monday after Fri 11 Dec
    assert.equal(parseDate('on 2026-13-45', NOW), null);
    assert.equal(parseDate('no date', NOW), null);
    assert.equal(parseHour('at 8'), 8);
    assert.equal(parseHour('around 8pm'), 20);
    assert.equal(parseHour('at 99'), null);

    const parsed = parseMessage('Routes from Cairo to Aswan tomorrow, the cheapest', {
        matchStation,
        now: NOW,
        context: {},
    });
    assert.equal(parsed.intent, 'find_routes');
    assert.equal(parsed.route.from.city, 'Cairo');
    assert.equal(parsed.route.to.city, 'Aswan');
    assert.equal(parsed.route.date, '2026-12-12');
    assert.equal(parsed.route.priority, 'cheapest');
});

test('UT-CHAT-03 one station takes the other end from the previous question', () => {
    const context = { route: { from: { city: 'Cairo' }, to: { city: 'Aswan' }, date: '2026-12-12' } };
    const luxor = parseMessage('what about from Luxor?', { matchStation, now: NOW, context });
    assert.equal(luxor.route.from.city, 'Luxor');
    assert.equal(luxor.route.to.city, 'Aswan');
    assert.equal(luxor.route.date, '2026-12-12');

    const toOnly = parseMessage('trains to Aswan', { matchStation, now: NOW, context: {} });
    assert.equal(toOnly.route.to.city, 'Aswan');
    assert.equal(toOnly.route.from, null);
    assert.equal(toOnly.intent, 'schedule');
});

test('UT-CHAT-04 phrases map to the intended tool', () => {
    const intentOf = (message) =>
        parseMessage(message, { matchStation, now: NOW, context: { route: { from: { city: 'Cairo' }, to: { city: 'Aswan' } } } }).intent;
    assert.equal(intentOf('why is the safest route recommended?'), 'explain_route');
    assert.equal(intentOf('when is the next train from Cairo to Luxor?'), 'schedule');
    assert.equal(intentOf('which routes are most delayed at 8?'), 'delay');
    assert.equal(intentOf('show my bookings'), 'my_bookings');
    assert.equal(intentOf('will my train be delayed?'), 'my_trips_delay');
    assert.equal(intentOf('status of booking 12'), 'booking_status');
    assert.equal(intentOf('what is the difference between direct and multi-segment journeys?'), 'direct_vs_transfer');
    assert.equal(intentOf('help'), 'help');
    assert.equal(intentOf('which stations are there?'), 'stations');
    assert.equal(intentOf('system overview'), 'system_overview');
});

// ── tools ──────────────────────────────────────────────────────────────────

test('UT-CHAT-05 a route question answers from the planner and links to it', async () => {
    const { service, calls } = makeService();
    const result = await ask(service, 'Routes from Cairo to Aswan tomorrow');

    assert.equal(result.intent, 'find_routes');
    assert.equal(result.tool, 'find_routes');
    assert.deepEqual(calls[0], ['planRoute', { from: 'Cairo', to: 'Aswan', date: '2026-12-12' }]);
    assert.equal(result.data.options.length, 3);
    assert.match(result.reply, /Fastest — Cairo → Luxor → Aswan: 9h 10m, EGP 457\.5/);
    assert.match(result.reply, /historical averages/);
    assert.equal(result.links[0].to, '/smart-route?from=1&to=11&date=2026-12-12');
});

test('UT-CHAT-06 a follow-up reuses the stations and date of the previous question', async () => {
    const { service, calls } = makeService();
    await ask(service, 'Routes from Cairo to Aswan tomorrow');
    const result = await ask(service, 'what about the cheapest?');

    assert.equal(result.intent, 'find_routes');
    assert.equal(calls[1][1].from, 'Cairo');
    assert.equal(calls[1][1].date, '2026-12-12');
    assert.match(result.reply, /Why it is chosen: Selected for cheapest/);
    assert.equal(result.links[1].to, '/smart-route?from=1&to=11&date=2026-12-12&priority=cheapest');
});

test('UT-CHAT-07 "why" explains the recommended option with the planner explanation', async () => {
    const { service } = makeService();
    await ask(service, 'routes from Cairo to Aswan');
    const result = await ask(service, 'why is the safest route recommended?');

    assert.equal(result.tool, 'explain_route');
    assert.match(result.reply, /Safest: 750 minutes, EGP 450/);
    assert.match(result.reply, /Fastest: 550 minutes/);
});

test('UT-CHAT-08 schedule answers list direct trains with status and expected delay', async () => {
    const { service } = makeService();
    const result = await ask(service, 'next trains from Cairo to Luxor');

    assert.equal(result.tool, 'next_departures');
    assert.match(result.reply, /08:00–14:30 T001 \(express\) — 54\.7 min expected delay/);
    assert.match(result.reply, /12:00–19:00 T006 — CANCELLED/);
    assert.match(result.reply, /05:30–07:30 T008 \(express\) — DEPARTED/);
    assert.doesNotMatch(result.reply, /05:30–07:30 T008[^\n]*seats free/);
});

test('UT-CHAT-09 a delay question without stations uses the heatmap', async () => {
    const { service } = makeService();
    const result = await ask(service, 'which routes are most delayed at 8?');

    assert.equal(result.tool, 'delay_outlook');
    assert.match(result.reply, /around 08:00/);
    assert.match(result.reply, /Tanta - Mansoura about 45 min/);
});

test('UT-CHAT-10 bookings shown are the signed-in passenger\'s own only', async () => {
    const { service } = makeService();
    const mine = await ask(service, 'show my bookings', 1);
    assert.equal(mine.tool, 'my_bookings');
    assert.match(mine.reply, /#12 Cairo to Luxor/);
    assert.match(mine.reply, /#9 /);
    assert.doesNotMatch(mine.reply, /#99/);

    // Another passenger's booking number is "not found", whether it exists or not
    const notMine = await ask(service, 'status of booking 99', 1);
    assert.match(notMine.reply, /cannot find booking #99 among your bookings/);
    const theirs = await ask(service, 'status of booking 99', 2);
    assert.match(theirs.reply, /Booking #99/);
    assert.match(theirs.reply, /CANCELLED/);
});

test('UT-CHAT-11 a passenger is warned about delays and cancellations on upcoming trips', async () => {
    const { service } = makeService();
    const delayed = await ask(service, 'will my train be delayed?', 1);
    assert.equal(delayed.tool, 'my_trips_delay');
    assert.match(delayed.reply, /#12 .*about 45 min expected delay/);
    assert.doesNotMatch(delayed.reply, /#9 /); // a past, cancelled trip is not upcoming

    const cancelled = await ask(service, 'will my train be delayed?', 2);
    assert.match(cancelled.reply, /#99 .*journey CANCELLED/);
});

test('UT-CHAT-12 system figures are refused to passengers and given to administrators', async () => {
    const { service } = makeService();
    const denied = await ask(service, 'system overview', 1, 'passenger');
    assert.equal(denied.denied, true);
    assert.equal(denied.data, undefined);

    const allowed = await ask(service, 'system overview', 3, 'admin');
    assert.match(allowed.reply, /Trains: active 16, maintenance 1/);
    assert.match(allowed.reply, /Journeys: scheduled 160, cancelled 3/);
    assert.equal((await ask(service, 'system overview', 4, 'super_admin')).denied, undefined);
});

test('UT-CHAT-13 general questions and unrecognised messages get useful answers', async () => {
    const { service } = makeService();
    const direct = await ask(service, 'what is the difference between direct and multi-segment journeys?');
    assert.equal(direct.tool, 'direct_vs_transfer');
    assert.match(direct.reply, /15 to 240 minutes/);

    const help = await ask(service, 'help');
    assert.equal(help.tool, 'help');
    assert.equal(help.suggestions.length, 3);
    assert.match(help.reply, /no language model/);

    const vague = await ask(service, 'find a route please');
    assert.equal(vague.tool, 'need_stations');
    assert.match(vague.reply, /Tell me both stations/);
});

test('UT-CHAT-14 what the planner refuses is passed on as its own message', async () => {
    const service = createChatbotService({
        data: {
            stations: async () => STATIONS,
            planRoute: async () => {
                throw badRequest('Travel date cannot be in the past');
            },
        },
        now: () => NOW,
    });
    const result = await service.handle({ userId: 1, role: 'passenger', message: 'routes from Cairo to Aswan on 2020-01-01' });
    assert.equal(result.intent, 'find_routes');
    assert.equal(result.reply, 'Travel date cannot be in the past');
});

test('UT-CHAT-15 a tool that changes data runs only after an explicit confirmation', async () => {
    let runs = 0;
    const writing = {
        ...TOOLS,
        find_routes: {
            ...TOOLS.find_routes,
            writes: true,
            run: async () => {
                runs += 1;
                return { reply: 'done' };
            },
        },
    };
    const { service } = makeService({ tools: writing });

    const asked = await ask(service, 'routes from Cairo to Aswan');
    assert.equal(asked.requiresConfirmation, true);
    assert.equal(runs, 0, 'the tool must not run on the first message');

    const confirmed = await ask(service, 'confirm');
    assert.equal(confirmed.tool, 'find_routes');
    assert.equal(confirmed.reply, 'done');
    assert.equal(runs, 1);

    // A different message in between cancels the pending action
    await ask(service, 'routes from Cairo to Aswan');
    await ask(service, 'help');
    const late = await ask(service, 'confirm');
    assert.match(late.reply, /nothing to confirm/);
    assert.equal(runs, 1);
});

test('UT-CHAT-16 one passenger\'s conversation is not visible to another', async () => {
    const { service } = makeService();
    await ask(service, 'routes from Cairo to Aswan', 1);
    const other = await ask(service, 'what about the cheapest?', 2);
    assert.equal(other.tool, 'need_stations');
});

// ── HTTP handler ───────────────────────────────────────────────────────────

function mockRes() {
    const out = { statusCode: 200, body: null };
    return {
        out,
        status(code) { out.statusCode = code; return this; },
        json(payload) { out.body = payload; return this; },
    };
}

test('UT-CHAT-17 the chat handler validates the request before the assistant sees it', async () => {
    const seen = [];
    const { chatHandler } = createChatbotController({
        handle: async (args) => {
            seen.push(args);
            return { reply: 'ok', intent: 'help', tool: 'help' };
        },
    });
    // Invalid requests throw an HttpError; the global error handler turns it into the response
    const statusOf = (req) => chatHandler(req, mockRes()).then(() => 200, (error) => error.statusCode);

    assert.equal(await statusOf({ body: { message: 'hello' } }), 401, 'no verified user, no answer');

    const user = { user_id: 5, role: 'passenger' };
    for (const message of ['', '   ', 42, undefined, 'x'.repeat(501)])
        assert.equal(await statusOf({ user, body: { message } }), 400, String(message));
    assert.equal(seen.length, 0);

    const res = mockRes();
    await chatHandler({ user, body: { message: '  show my bookings ', userId: 999 } }, res);
    assert.equal(res.out.statusCode, 200);
    assert.deepEqual(seen, [{ userId: 5, role: 'passenger', message: 'show my bookings' }]);
    assert.equal(res.out.body.success, true);
    assert.equal(res.out.body.data.engine, 'rules');
    assert.equal(res.out.body.data.reply, 'ok');
});
