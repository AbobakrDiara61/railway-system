/**
 * Idempotent seed for the Smart Route Planner network and its journeys.
 *
 * Adds (never deletes):
 *   1. 11 Egyptian stations with coordinates (lat/lng)
 *   2. Connected Delta + Upper Egypt routes (with realistic distance_km)
 *   3. Trains with carriages + seats, and a roster in which no train is on two
 *      trips at once
 *   4. Historical 'completed' journeys with realistic delay patterns, plus a
 *      set of early-morning trips that ran on time
 *   5. Scheduled journeys for the coming days: real connections, tight (<15m)
 *      and impossible connections, transfers that beat direct routes, a few
 *      trips the operator cancels on a given weekday, and a train in maintenance
 *
 * All of it is simulated demo data, not operational railway data. See docs/data-guide.md.
 *
 * Usage:
 *   node scripts/seedRouteNetwork.js [--days-ahead 7]
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

import pool from '../src/config/db.js';

// Deterministic PRNG (Mulberry32) so seeded delay patterns are reproducible
function createRng(seed = 20261203) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const pad2 = (n) => String(n).padStart(2, '0');
const toMySqlDateTime = (d) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ` +
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

const addMinutes = (d, mins) => new Date(d.getTime() + mins * 60_000);

const STATIONS = [
    { station_name: 'Cairo Station',      city: 'Cairo',      state: 'Cairo',       latitude: 30.062600, longitude: 31.249700 },
    { station_name: 'Giza Station',       city: 'Giza',       state: 'Giza',        latitude: 30.013100, longitude: 31.208900 },
    { station_name: 'Tanta Station',      city: 'Tanta',      state: 'Gharbia',     latitude: 30.786500, longitude: 31.000400 },
    { station_name: 'Sidi Gaber Station', city: 'Alexandria', state: 'Alexandria',  latitude: 31.219400, longitude: 29.942000 },
    { station_name: 'Mansoura Station',   city: 'Mansoura',   state: 'Dakahlia',    latitude: 31.040900, longitude: 31.378500 },
    { station_name: 'Beni Suef Station',  city: 'Beni Suef',  state: 'Beni Suef',   latitude: 29.066100, longitude: 31.099400 },
    { station_name: 'Minya Station',      city: 'Minya',      state: 'Minya',       latitude: 28.109900, longitude: 30.750300 },
    { station_name: 'Asyut Station',      city: 'Asyut',      state: 'Asyut',       latitude: 27.180900, longitude: 31.183700 },
    { station_name: 'Sohag Station',      city: 'Sohag',      state: 'Sohag',       latitude: 26.559100, longitude: 31.695700 },
    { station_name: 'Luxor Station',      city: 'Luxor',      state: 'Luxor',       latitude: 25.687200, longitude: 32.639600 },
    { station_name: 'Aswan Station',      city: 'Aswan',      state: 'Aswan',       latitude: 24.088900, longitude: 32.899800 },
];

// T001, T004, T005, T006 and T007 existed before the roster; the rest were added with it.
const TRAINS = [
    { train_number: 'T001', type: 'express', driver_name: 'Samir Abdel-Rahman', status: 'active' },
    // In maintenance: its trip stays in the timetable, but the planner never offers it
    { train_number: 'T002', type: 'normal',  driver_name: 'Fatma El-Sayed',     status: 'maintenance' },
    { train_number: 'T003', type: 'express', driver_name: 'Khaled Mostafa',     status: 'active' },
    { train_number: 'T004', type: 'express', driver_name: 'Tarek Mansour',      status: 'active' },
    { train_number: 'T005', type: 'normal',  driver_name: 'Hossam Adel',        status: 'active' },
    { train_number: 'T006', type: 'express', driver_name: 'Youssef Nabil',      status: 'active' },
    { train_number: 'T007', type: 'normal',  driver_name: 'Mahmoud Samir',      status: 'active' },
    { train_number: 'T008', type: 'express', driver_name: 'Amr Hussein',        status: 'active' },
    { train_number: 'T009', type: 'normal',  driver_name: 'Sherif Lotfy',       status: 'active' },
    { train_number: 'T010', type: 'express', driver_name: 'Hoda Ibrahim',       status: 'active' },
    { train_number: 'T011', type: 'normal',  driver_name: 'Mona Salah',         status: 'active' },
    { train_number: 'T012', type: 'express', driver_name: 'Mostafa Kamel',      status: 'active' },
    { train_number: 'T013', type: 'normal',  driver_name: 'Hany Gomaa',         status: 'active' },
    { train_number: 'T014', type: 'express', driver_name: 'Laila Nour',         status: 'active' },
    { train_number: 'T015', type: 'normal',  driver_name: 'Dalia Farid',        status: 'active' },
    { train_number: 'T016', type: 'express', driver_name: 'Ahmed Fawzi',        status: 'active' },
    { train_number: 'T017', type: 'normal',  driver_name: 'Tamer Essam',        status: 'active' },
    { train_number: 'T018', type: 'express', driver_name: 'Nesrin Adel',        status: 'active' },
];

/**
 * The trips each train runs every day: [route name, departure hour, minute, ride minutes].
 * A train is never on two trips at once, and its next trip starts where the
 * previous one ended (or leaves time to run there empty).
 */
const ROSTER = {
    // ── Express ──
    T001: [['Cairo - Luxor', 8, 0, 390], ['Luxor - Aswan', 19, 10, 160]],
    T003: [['Cairo - Minya', 7, 0, 150], ['Minya - Luxor', 10, 0, 285]],
    // One through train behind the "cheapest" Cairo -> Aswan route
    T004: [['Cairo - Minya', 7, 20, 140], ['Minya - Luxor', 9, 55, 270], ['Luxor - Aswan', 14, 45, 145]],
    T006: [['Cairo - Asyut', 8, 0, 240], ['Asyut - Aswan', 12, 30, 300]],
    T008: [['Alexandria - Cairo', 5, 30, 120], ['Cairo - Alexandria', 8, 0, 150]],
    T010: [['Alexandria - Cairo', 9, 0, 125], ['Cairo - Luxor', 12, 0, 420]],
    T012: [['Cairo - Alexandria', 13, 0, 155]],
    T014: [['Cairo - Giza', 7, 30, 20], ['Beni Suef - Minya', 10, 10, 95], ['Minya - Asyut', 12, 15, 100]],
    T016: [['Aswan - Luxor', 9, 0, 160], ['Luxor - Cairo', 12, 15, 420]],
    T018: [['Cairo - Tanta', 8, 0, 60], ['Tanta - Alexandria', 9, 30, 75], ['Tanta - Cairo', 14, 0, 60]],

    // ── Normal ──
    T002: [['Cairo - Alexandria', 16, 0, 155]],
    T005: [['Cairo - Aswan', 7, 0, 750]],
    T007: [['Giza - Beni Suef', 8, 15, 85], ['Asyut - Sohag', 14, 25, 75], ['Sohag - Luxor', 16, 10, 150]],
    T009: [['Asyut - Aswan', 11, 45, 320]], // leaves before the 12:00 train arrives: an impossible connection
    T011: [['Asyut - Aswan', 12, 10, 310]], // 10 minutes after that arrival: shorter than the 15-minute minimum
    T013: [['Tanta - Mansoura', 9, 10, 55]], // 10 minutes after the 09:00 arrival: too short as well
    T015: [['Tanta - Mansoura', 9, 20, 55], ['Mansoura - Tanta', 12, 30, 55]], // the rush-hour bottleneck link
    T017: [['Cairo - Mansoura', 11, 0, 165]],
};

/**
 * Trips the operator cancels on one weekday of each week (0 = Sunday).
 * Any five-day window contains at least two of them.
 */
const CANCELLATIONS = [
    { route: 'Cairo - Alexandria', dep: [13, 0], weekday: 2 }, // Tuesday
    { route: 'Cairo - Mansoura',   dep: [11, 0], weekday: 5 }, // Friday
    { route: 'Luxor - Cairo',      dep: [12, 15], weekday: 0 }, // Sunday
];

// [route_name, origin_city, dest_city, distance_km, baseDelayMin, travelMinutesExpress]
const ROUTES = [
    ['Cairo - Alexandria',     'Cairo',      'Alexandria', 225,  9,  150],
    ['Cairo - Aswan',          'Cairo',      'Aswan',      900, 16,  720],
    ['Cairo - Luxor',          'Cairo',      'Luxor',      700, 13,  390],
    ['Alexandria - Mansoura',  'Alexandria', 'Mansoura',   150, 18,  135],
    ['Cairo - Tanta',          'Cairo',      'Tanta',       90, 14,   60],
    ['Tanta - Alexandria',     'Tanta',      'Alexandria', 135,  8,   75],
    ['Tanta - Mansoura',       'Tanta',      'Mansoura',    60, 22,   50],
    ['Cairo - Mansoura',       'Cairo',      'Mansoura',   150, 15,  125],
    ['Alexandria - Cairo',     'Alexandria', 'Cairo',      225,  8,  120],
    ['Tanta - Cairo',          'Tanta',      'Cairo',       90, 11,   60],
    ['Mansoura - Tanta',       'Mansoura',   'Tanta',       60, 20,   50],
    ['Cairo - Giza',           'Cairo',      'Giza',        20,  2,   20],
    ['Giza - Beni Suef',       'Giza',       'Beni Suef',  115,  4,   85],
    ['Beni Suef - Minya',      'Beni Suef',  'Minya',      125,  5,   95],
    ['Minya - Asyut',          'Minya',      'Asyut',      135,  6,  100],
    ['Asyut - Sohag',          'Asyut',      'Sohag',      100,  7,   75],
    ['Sohag - Luxor',          'Sohag',      'Luxor',      205, 16,  150],
    ['Luxor - Aswan',          'Luxor',      'Aswan',      215,  7,  160],
    ['Cairo - Minya',          'Cairo',      'Minya',      245,  6,  150],
    ['Minya - Luxor',          'Minya',      'Luxor',      425,  8,  285],
    ['Cairo - Asyut',          'Cairo',      'Asyut',      380,  5,  240],
    ['Asyut - Aswan',          'Asyut',      'Aswan',      520,  5,  300],
    ['Aswan - Luxor',          'Aswan',      'Luxor',      215,  7,  160],
    ['Luxor - Cairo',          'Luxor',      'Cairo',      700, 12,  420],
];

const HOLIDAY_MD = new Set(['01-07', '01-25', '03-20', '04-25', '05-01', '07-23']);

function computeLogicalDelay(routeMeta, depDate, trainType, rng) {
    const [, , , distanceKm, baseDelay] = routeMeta;
    const hour = depDate.getHours();
    const month = depDate.getMonth() + 1;
    const weekday = depDate.getDay(); // 0=Sun .. 5=Fri .. 6=Sat
    const md = `${pad2(month)}-${pad2(depDate.getDate())}`;

    let delay = baseDelay;

    // Rush hours: 07-09 and 16-19 significantly higher
    if (hour >= 7 && hour <= 9) delay += 13;
    else if (hour >= 16 && hour <= 19) delay += 16;
    else if (hour >= 20) delay += 4;
    else delay += 1;

    // Summer months (Jun-Aug): heat restrictions raise delays
    if (month >= 6 && month <= 8) {
        delay += distanceKm >= 350 ? 14 : 9;
    }

    // Fridays & public holidays: intercity spikes, short commuter drops slightly
    if (weekday === 5 || HOLIDAY_MD.has(md)) {
        delay += distanceKm >= 180 ? 9 : -3;
    }

    // Normal trains are slightly slower / more delay-prone than express
    if (trainType === 'normal') delay += 6;

    // Distance factor + small random noise (-3..+3)
    delay += Math.round(distanceKm * 0.012);
    delay += Math.round((rng() - 0.5) * 6);

    return Math.max(0, Math.round(delay));
}

async function ensureStations(conn) {
    const cityToId = new Map();
    for (const st of STATIONS) {
        const [rows] = await conn.query(
            'SELECT station_id, latitude, longitude FROM station WHERE city = ? LIMIT 1',
            [st.city]
        );
        if (rows.length > 0) {
            const id = rows[0].station_id;
            if (rows[0].latitude === null || rows[0].longitude === null) {
                await conn.query(
                    'UPDATE station SET latitude = ?, longitude = ? WHERE station_id = ?',
                    [st.latitude, st.longitude, id]
                );
            }
            cityToId.set(st.city, id);
        } else {
            const [res] = await conn.query(
                'INSERT INTO station (station_name, city, state, latitude, longitude) VALUES (?, ?, ?, ?, ?)',
                [st.station_name, st.city, st.state, st.latitude, st.longitude]
            );
            cityToId.set(st.city, res.insertId);
        }
    }
    return cityToId;
}

async function ensureTrainsAndSeats(conn) {
    for (const tr of TRAINS) {
        const [rows] = await conn.query(
            'SELECT train_id FROM train WHERE train_number = ? LIMIT 1',
            [tr.train_number]
        );
        if (rows.length === 0) {
            await conn.query(
                'INSERT INTO train (train_number, type, driver_name, status) VALUES (?, ?, ?, ?)',
                [tr.train_number, tr.type, tr.driver_name, tr.status]
            );
        }
    }

    // Ensure every train has at least 1 carriage and 20 seats so seat availability checks pass
    const [allTrains] = await conn.query('SELECT train_id, train_number, type FROM train');
    const trainMap = new Map();

    for (const tr of allTrains) {
        trainMap.set(tr.train_number, tr);
        const [carriages] = await conn.query(
            'SELECT carriage_id FROM carriage WHERE train_id = ? LIMIT 1',
            [tr.train_id]
        );
        let carriageId;
        if (carriages.length === 0) {
            const cls = tr.type === 'express' ? 'first' : 'economy';
            const [cRes] = await conn.query(
                'INSERT INTO carriage (train_id, carriage_number, capacity, class) VALUES (?, ?, ?, ?)',
                [tr.train_id, 'C1', 48, cls]
            );
            carriageId = cRes.insertId;
        } else {
            carriageId = carriages[0].carriage_id;
        }

        const [seatCount] = await conn.query(
            'SELECT COUNT(*) AS cnt FROM seat WHERE carriage_id = ?',
            [carriageId]
        );
        if (seatCount[0].cnt === 0) {
            const seatValues = [];
            for (let row = 1; row <= 5; row++) {
                for (const col of ['A', 'B', 'C', 'D']) {
                    const seatType = col === 'A' || col === 'D' ? 'window' : 'aisle';
                    seatValues.push([carriageId, `${row}${col}`, seatType]);
                }
            }
            await conn.query(
                'INSERT INTO seat (carriage_id, seat_number, seat_type) VALUES ?',
                [seatValues]
            );
        }
    }
    return trainMap;
}

async function ensureRoutes(conn, cityToId) {
    const routeMap = new Map();
    for (const r of ROUTES) {
        const [routeName, origCity, destCity, distKm] = r;
        const origId = cityToId.get(origCity);
        const destId = cityToId.get(destCity);

        const [existing] = await conn.query(
            'SELECT route_id FROM route WHERE origin_station_id = ? AND destination_station_id = ? LIMIT 1',
            [origId, destId]
        );
        if (existing.length > 0) {
            routeMap.set(routeName, { route_id: existing[0].route_id, meta: r });
        } else {
            const [ins] = await conn.query(
                'INSERT INTO route (route_name, origin_station_id, destination_station_id, distance_km) VALUES (?, ?, ?, ?)',
                [routeName, origId, destId, distKm]
            );
            routeMap.set(routeName, { route_id: ins.insertId, meta: r });
        }
    }
    return routeMap;
}

/**
 * A historical trip is identified by its route and departure, not by its train:
 * the train can change (see ensureHistoricalRoster), the trip stays the same one.
 */
async function insertHistoricalJourneyIfAbsent(conn, { route_id, depStr, arrStr, delay_minutes, actualArrStr }) {
    const [existing] = await conn.query(
        `SELECT journey_id FROM journey_instance
         WHERE route_id = ? AND departure_date_time = ? AND status = 'completed' LIMIT 1`,
        [route_id, depStr]
    );
    if (existing.length > 0) return false;

    await conn.query(
        `INSERT INTO journey_instance
            (train_id, route_id, departure_date_time, arrival_date_time, status, delay_minutes, actual_arrival_date_time)
         VALUES (SELECT train_id FROM train WHERE type = ? ORDER BY train_id LIMIT 1, ?, ?, ?, 'completed', ?, ?)`,
        ['express', route_id, depStr, arrStr, delay_minutes, actualArrStr]
    );
    return true;
}

/**
 * The historical trips were generated route by route, so one train could end up
 * on two overlapping trips. Give every overlapping trip the first train of the
 * same type that is free in that window. Delays do not change (they depend on
 * the train type), and a trip that already has tickets keeps its train.
 * Returns how many trips were moved; a second run moves none.
 */
async function ensureHistoricalRoster(conn, trainMap) {
    const trainById = new Map([...trainMap.values()].map((t) => [Number(t.train_id), t]));
    const byType = new Map();
    for (const train of [...trainMap.values()].sort((a, b) => Number(a.train_id) - Number(b.train_id))) {
        if (!byType.has(train.type)) byType.set(train.type, []);
        byType.get(train.type).push(train);
    }

    const [rows] = await conn.query(
        `SELECT j.journey_id, j.train_id, j.departure_date_time, j.arrival_date_time,
                EXISTS(SELECT 1 FROM ticket tk WHERE tk.journey_id = j.journey_id) AS has_tickets
         FROM journey_instance j
         WHERE j.status = 'completed'
         ORDER BY j.departure_date_time, j.journey_id`
    );
    const busy = new Map(); // train id -> [[start ms, end ms], …]
    const overlaps = (train, start, end) =>
        (busy.get(train.train_id) ?? []).some(([s, e]) => s < end && start < e);

    let moved = 0;
    for (const row of rows) {
        const start = new Date(row.departure_date_time).getTime();
        const end = new Date(row.arrival_date_time).getTime();
        const current = trainById.get(Number(row.train_id));
        let target = current;
        if (!Number(row.has_tickets) && current && overlaps(current, start, end)) {
            target = (byType.get(current.type) ?? []).find((train) => !overlaps(train, start, end)) ?? current;
        }
        if (target && Number(target.train_id) !== Number(row.train_id)) {
            await conn.query('UPDATE journey_instance SET train_id = ? WHERE journey_id = ?', [target.train_id, row.journey_id]);
            moved++;
        }
        if (target) {
            if (!busy.has(target.train_id)) busy.set(target.train_id, []);
            busy.get(target.train_id).push([start, end]);
        }
    }
    return moved;
}

/** The time-of-day key of a roster trip: "HH:MM" */
const timeKey = (hour, minute) => `${pad2(hour)}:${pad2(minute)}`;

/** Every roster trip as one record. */
function rosterTrips(routeMap) {
    const trips = [];
    for (const [trainNumber, legs] of Object.entries(ROSTER)) {
        for (const [routeName, depH, depM, durMin] of legs) {
            const routeInfo = routeMap.get(routeName);
            if (!routeInfo) continue;
            const cancelled = CANCELLATIONS.find((c) => c.route === routeName && timeKey(...c.dep) === timeKey(depH, depM));
            trips.push({ trainNumber, routeInfo, depH, depM, durMin, cancelledOn: cancelled?.weekday ?? null });
        }
    }
    return trips;
}

/** What a scheduled trip becomes once it has run: completed, with the delay it "had". */
async function closePastSeedTrips(conn, routeMap, trainMap, now) {
    const signatures = new Map();
    for (const trip of rosterTrips(routeMap)) {
        signatures.set(`${trip.routeInfo.route_id}|${timeKey(trip.depH, trip.depM)}`, trip);
    }
    const [rows] = await conn.query(
        `SELECT journey_id, route_id, train_id, departure_date_time
         FROM journey_instance
         WHERE status = 'scheduled' AND arrival_date_time < ?`,
        [toMySqlDateTime(now)]
    );
    let closed = 0;
    for (const row of rows) {
        const depDate = new Date(row.departure_date_time);
        const trip = signatures.get(`${row.route_id}|${timeKey(depDate.getHours(), depDate.getMinutes())}`);
        if (!trip) continue; // not a seeded trip: leave it to whoever created it
        const delay = computeLogicalDelay(trip.routeInfo.meta, depDate, trainMap.get(trip.trainNumber)?.type ?? 'express', createRng(row.journey_id));
        await conn.query(
            `UPDATE journey_instance
             SET status = 'completed', delay_minutes = ?, actual_arrival_date_time = DATE_ADD(arrival_date_time, INTERVAL ? MINUTE)
             WHERE journey_id = ?`,
            [delay, delay, row.journey_id]
        );
        closed++;
    }
    return closed;
}

/**
 * Make one scheduled trip exist for this route and departure, whichever train an
 * earlier run of the seed gave it. A trip that already has tickets keeps its
 * train, because those tickets hold seats of that train.
 * Returns 'inserted', 'rerouted', 'cancelled', or 'kept'.
 */
async function syncScheduledTrip(conn, { train, routeInfo, depDate, arrDate, cancelled }) {
    const depStr = toMySqlDateTime(depDate);
    const [rows] = await conn.query(
        `SELECT j.journey_id, j.train_id, j.status,
                EXISTS(SELECT 1 FROM ticket tk WHERE tk.journey_id = j.journey_id) AS has_tickets
         FROM journey_instance j
         WHERE j.route_id = ? AND j.departure_date_time = ?
         LIMIT 2`,
        [routeInfo.route_id, depStr]
    );

    if (rows.length === 0) {
        await conn.query(
            `INSERT INTO journey_instance
                (train_id, route_id, departure_date_time, arrival_date_time, status)
             VALUES (?, ?, ?, ?, ?)`,
            [train.train_id, routeInfo.route_id, depStr, toMySqlDateTime(arrDate), cancelled ? 'cancelled' : 'scheduled']
        );
        return 'inserted';
    }
    const row = rows[0];
    const changes = [];
    const params = [];
    if (cancelled && row.status === 'scheduled') {
        changes.push('status = ?');
        params.push('cancelled');
    }
    if (Number(row.train_id) !== Number(train.train_id) && !Number(row.has_tickets)) {
        changes.push('train_id = ?');
        params.push(train.train_id);
    }
    if (changes.length === 0) return 'kept';
    await conn.query(`UPDATE journey_instance SET ${changes.join(', ')} WHERE journey_id = ?`, [...params, row.journey_id]);
    return changes.includes('train_id = ?') ? 'rerouted' : 'cancelled';
}

async function seedFutureScheduledJourneys(conn, routeMap, trainMap, daysAheadCount, now) {
    const counts = { inserted: 0, rerouted: 0, cancelled: 0, kept: 0 };
    const daysAhead = Array.from({ length: daysAheadCount }, (_, idx) => idx + 1);
    const trips = rosterTrips(routeMap);

    for (const offset of daysAhead) {
        const baseDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 0, 0, 0);
        for (const trip of trips) {
            const train = trainMap.get(trip.trainNumber);
            if (!train) continue; // a train of the roster is missing (should not happen)

            const depDate = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate(), trip.depH, trip.depM, 0);
            const arrDate = addMinutes(depDate, trip.durMin);
            const result = await syncScheduledTrip(conn, {
                train,
                routeInfo: trip.routeInfo,
                depDate,
                arrDate,
                cancelled: trip.cancelledOn === depDate.getDay(),
            });
            counts[result]++;
        }
    }
    return counts;
}

async function seedHistoricalJourneys(conn, routeMap, trainMap) {
    const rng = createRng(20261203);
    const activeTrains = ['T001', 'T004', 'T005', 'T006', 'T007'].map((n) => trainMap.get(n)).filter(Boolean);

    // Sample dates across Jan-Aug 2026 (winter, spring, summer, Fridays & holidays)
    const sampleDates = [
        '2026-01-07', '2026-01-09', '2026-01-12', '2026-01-25', '2026-02-06', '2026-02-14',
        '2026-03-20', '2026-04-10', '2026-04-25', '2026-05-01', '2026-05-15', '2026-06-12',
        '2026-07-03', '2026-07-17', '2026-07-23', '2026-08-07', '2026-08-14', '2026-08-21',
    ];
    const hours = [6, 8, 11, 14, 17, 19, 21];

    let inserted = 0;
    let routeIdx = 0;
    for (const [, routeInfo] of routeMap) {
        const [, , , , , baseExpressMin] = routeInfo.meta;
        // ~15-18 historical trips per route across varied dates & hours -> ~380 rows total
        for (let i = 0; i < 16; i++) {
            const dateStr = sampleDates[(routeIdx * 3 + i) % sampleDates.length];
            const hour = hours[(routeIdx + i) % hours.length];
            const tr = activeTrains[(routeIdx + i) % activeTrains.length];

            const depDate = new Date(`${dateStr}T${pad2(hour)}:00:00`);
            const durationMin = tr.type === 'normal' ? Math.round(baseExpressMin * 1.15) : baseExpressMin;
            const arrDate = addMinutes(depDate, durationMin);
            const delayMin = computeLogicalDelay(routeInfo.meta, depDate, tr.type, rng);
            const actualArrDate = addMinutes(arrDate, delayMin);

            const didInsert = await insertHistoricalJourneyIfAbsent(conn, {
                route_id: routeInfo.route_id,
                depStr: toMySqlDateTime(depDate),
                arrStr: toMySqlDateTime(arrDate),
                delay_minutes: delayMin,
                actualArrStr: toMySqlDateTime(actualArrDate),
            });
            if (didInsert) inserted++;
        }
        routeIdx++;
    }

    // Early-morning trips on the short links of the Nile valley ran on time.
    // (None of these routes is on the Cairo -> Luxor or Cairo -> Aswan paths.)
    const onTimeRoutes = ['Cairo - Giza', 'Giza - Beni Suef', 'Beni Suef - Minya', 'Minya - Asyut', 'Asyut - Sohag', 'Sohag - Luxor'];
    let onTime = 0;
    for (const routeName of onTimeRoutes) {
        const routeInfo = routeMap.get(routeName);
        if (!routeInfo) continue;
        for (const dateStr of sampleDates.slice(0, 6)) {
            const depDate = new Date(`${dateStr}T05:30:00`);
            const arrDate = addMinutes(depDate, routeInfo.meta[5]);
            const didInsert = await insertHistoricalJourneyIfAbsent(conn, {
                route_id: routeInfo.route_id,
                depStr: toMySqlDateTime(depDate),
                arrStr: toMySqlDateTime(arrDate),
                delay_minutes: 0,
                actualArrStr: toMySqlDateTime(arrDate),
            });
            if (didInsert) onTime++;
        }
    }
    return { inserted, onTime };
}

function parseDaysAheadArg(argv = process.argv.slice(2)) {
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg.startsWith('--days-ahead=')) {
            const val = Number(arg.split('=')[1]);
            if (Number.isInteger(val) && val > 0 && val <= 60) return val;
            throw new Error(`Invalid --days-ahead value: ${arg}`);
        }
        if (arg === '--days-ahead') {
            const val = Number(argv[i + 1]);
            if (Number.isInteger(val) && val > 0 && val <= 60) return val;
            throw new Error(`Invalid --days-ahead value: ${argv[i + 1]}`);
        }
    }
    return 5;
}

async function printSummary(conn) {
    const [[stationRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM station');
    const [[routeRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM route');
    const [[trainRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM train');
    const [statusCounts] = await conn.query(
        'SELECT status, COUNT(*) AS count FROM journey_instance GROUP BY status ORDER BY status'
    );
    const [delayByRoute] = await conn.query(
        `SELECT r.route_name, r.distance_km, COUNT(*) AS trips,
                ROUND(AVG(j.delay_minutes), 1) AS avg_delay_min,
                MIN(j.delay_minutes) AS min_delay,
                MAX(j.delay_minutes) AS max_delay
         FROM journey_instance j
         JOIN route r ON r.route_id = j.route_id
         WHERE j.status = 'completed'
         GROUP BY r.route_id, r.route_name, r.distance_km
         ORDER BY avg_delay_min DESC`
    );
    const [rushCheck] = await conn.query(
        `SELECT
            CASE
                WHEN HOUR(departure_date_time) BETWEEN 7 AND 9 OR HOUR(departure_date_time) BETWEEN 16 AND 19 THEN 'rush_hour'
                ELSE 'off_peak'
            END AS period,
            COUNT(*) AS trips,
            ROUND(AVG(delay_minutes), 1) AS avg_delay_min
         FROM journey_instance
         WHERE status = 'completed'
         GROUP BY period`
    );
    const [seasonCheck] = await conn.query(
        `SELECT
            CASE WHEN MONTH(departure_date_time) IN (6,7,8) THEN 'summer' ELSE 'non_summer' END AS season,
            COUNT(*) AS trips,
            ROUND(AVG(delay_minutes), 1) AS avg_delay_min
         FROM journey_instance
         WHERE status = 'completed'
         GROUP BY season`
    );
    // A sound roster has none of these: the same train on two trips that overlap in time
    const conflictsOf = async (status) =>
        Number((await conn.query(
            `SELECT COUNT(*) AS cnt
             FROM journey_instance a
             JOIN journey_instance b
               ON a.train_id = b.train_id
              AND a.journey_id < b.journey_id
              AND a.departure_date_time < b.arrival_date_time
              AND b.departure_date_time < a.arrival_date_time
             WHERE a.status = ? AND b.status = ?`,
            [status, status]
        ))[0][0].cnt);

    console.log('\n=== ROUTE NETWORK SEED SUMMARY (simulated demo data) ===');
    console.log(`Stations: ${stationRow.cnt} | Routes: ${routeRow.cnt} | Trains: ${trainRow.cnt}`);
    console.log('\nJourneys by status:');
    console.table(statusCounts);
    console.log(
        `Train conflicts (one train on two trips at once): ${await conflictsOf('scheduled')} in the timetable, ` +
        `${await conflictsOf('completed')} in the history`
    );
    console.log('Average historical delay per route (completed journeys):');
    console.table(delayByRoute);
    console.log('Delay pattern sanity check — Rush hour vs Off-peak:');
    console.table(rushCheck);
    console.log('Delay pattern sanity check — Summer vs Non-summer:');
    console.table(seasonCheck);
}

(async () => {
    const daysAheadCount = parseDaysAheadArg();
    const now = new Date();
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const cityToId = await ensureStations(conn);
        const trainMap = await ensureTrainsAndSeats(conn);
        const routeMap = await ensureRoutes(conn, cityToId);
        const { inserted: histInserted, onTime } = await seedHistoricalJourneys(conn, routeMap, trainMap);
        const historyMoved = await ensureHistoricalRoster(conn, trainMap);
        const closed = await closePastSeedTrips(conn, routeMap, trainMap, now);
        const scheduled = await seedFutureScheduledJourneys(conn, routeMap, trainMap, daysAheadCount, now);
        await conn.commit();

        console.log(
            `Seed complete (days-ahead=${daysAheadCount}): ` +
            `+${histInserted} historical journeys (+${onTime} on time), ${historyMoved} historical trips moved to a free train, ` +
            `${closed} past trips closed as completed, ` +
            `scheduled trips: ${scheduled.inserted} inserted, ${scheduled.rerouted} moved to their roster train, ` +
            `${scheduled.cancelled} cancelled, ${scheduled.kept} unchanged.`
        );
        await printSummary(conn);
        process.exit(0);
    } catch (err) {
        await conn.rollback();
        console.error('Seed failed:', err);
        process.exit(1);
    } finally {
        conn.release();
    }
})();
