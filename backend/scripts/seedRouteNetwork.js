/**
 * Idempotent seed script for Smart Route Recommendation network & delay data.
 *
 * Adds:
 *   1. 11 Egyptian stations with coordinates (lat/lng)
 *   2. Connected Delta + Upper Egypt routes (with realistic distance_km)
 *   3. Additional active trains + carriages + seats (so available_seats > 0)
 *   4. Historical 'completed' journeys across 2026 with realistic delay patterns
 *   5. Multi-day future 'scheduled' journeys with real connections, tight (<15m)
 *      and impossible connections, and scenarios where transfers beat direct routes.
 *
 * Usage:
 *   node scripts/seedRouteNetwork.js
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

const TRAINS = [
    { train_number: 'T004', type: 'express', driver_name: 'Tarek Mansour',  status: 'active' },
    { train_number: 'T005', type: 'normal',  driver_name: 'Hossam Adel',    status: 'active' },
    { train_number: 'T006', type: 'express', driver_name: 'Youssef Nabil',  status: 'active' },
    { train_number: 'T007', type: 'normal',  driver_name: 'Mahmoud Samir',  status: 'active' },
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

async function insertJourneyIfAbsent(conn, { train_id, route_id, depStr, arrStr, status, delay_minutes = 0, actualArrStr = null }) {
    const [existing] = await conn.query(
        'SELECT journey_id FROM journey_instance WHERE train_id = ? AND route_id = ? AND departure_date_time = ? LIMIT 1',
        [train_id, route_id, depStr]
    );
    if (existing.length > 0) return false;

    await conn.query(
        `INSERT INTO journey_instance
            (train_id, route_id, departure_date_time, arrival_date_time, status, delay_minutes, actual_arrival_date_time)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [train_id, route_id, depStr, arrStr, status, delay_minutes, actualArrStr]
    );
    return true;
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

            const didInsert = await insertJourneyIfAbsent(conn, {
                train_id: tr.train_id,
                route_id: routeInfo.route_id,
                depStr: toMySqlDateTime(depDate),
                arrStr: toMySqlDateTime(arrDate),
                status: 'completed',
                delay_minutes: delayMin,
                actualArrStr: toMySqlDateTime(actualArrDate),
            });
            if (didInsert) inserted++;
        }
        routeIdx++;
    }
    return inserted;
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

async function seedFutureScheduledJourneys(conn, routeMap, trainMap, daysAheadCount = 5) {
    const now = new Date();
    const daysAhead = Array.from({ length: daysAheadCount }, (_, idx) => idx + 1);

    // [routeName, trainNum, depHour, depMin, durationMin]
    const dailySchedule = [
        // ── Scenario 1: Cairo -> Aswan (Transfer via Asyut beats Direct on TIME) ──
        ['Cairo - Aswan',         'T005',  7,  0, 750], // 07:00 -> 19:30 (12h30m direct, normal)
        ['Cairo - Asyut',         'T004',  8,  0, 240], // 08:00 -> 12:00 (4h)
        ['Asyut - Aswan',         'T006', 12, 30, 300], // 12:30 -> 17:30 (5h, +30m valid transfer = 9h30m total!)
        ['Asyut - Aswan',         'T007', 12, 10, 310], // 12:10 -> 17:20 (TIGHT: 10m < 15m MIN_TRANSFER -> rejected!)
        ['Asyut - Aswan',         'T005', 11, 45, 320], // 11:45 -> 17:05 (IMPOSSIBLE: departs before 12:00 arrival!)

        // ── Scenario 2: Cairo -> Luxor (Fastest vs Cheapest transfer vs Safest off-peak) ──
        ['Cairo - Luxor',         'T001',  8,  0, 390], // 08:00 -> 14:30 (Fastest, 350 EGP, rush-hour higher delay)
        ['Cairo - Minya',         'T004',  7,  0, 150], // 07:00 -> 09:30 (122.50 EGP)
        ['Minya - Luxor',         'T006', 10,  0, 285], // 10:00 -> 14:45 (212.50 EGP -> 335 EGP total = Cheapest!)
        ['Cairo - Luxor',         'T006', 12,  0, 420], // 12:00 -> 19:00 (Off-peak midday = Safest, 0 transfers)

        // ── Scenario 3: Alexandria -> Aswan (No direct line -> requires transfers) ──
        ['Alexandria - Cairo',    'T004',  5, 30, 120], // 05:30 -> 07:30 (connects to 08:00 Cairo->Asyut->Aswan!)
        ['Alexandria - Cairo',    'T006',  9,  0, 125], // 09:00 -> 11:05

        // ── Scenario 4: Cairo -> Mansoura & Delta (Delay bottleneck on Tanta-Mansoura) ──
        ['Cairo - Mansoura',      'T007', 11,  0, 165], // 11:00 -> 13:45 (off-peak direct)
        ['Cairo - Tanta',         'T004',  8,  0,  60], // 08:00 -> 09:00
        ['Tanta - Mansoura',      'T005',  9, 20,  55], // 09:20 -> 10:15 (high bottleneck delay at rush hour)
        ['Tanta - Mansoura',      'T007',  9, 10,  55], // 09:10 -> 10:05 (TIGHT: 10m < 15m -> rejected)
        ['Tanta - Alexandria',    'T006',  9, 30,  75], // 09:30 -> 10:45
        ['Cairo - Alexandria',    'T001',  8,  0, 150], // 08:00 -> 10:30
        ['Cairo - Alexandria',    'T006', 13,  0, 155], // 13:00 -> 15:35

        // ── Upper Egypt & Delta connecting chain across all 11 stations ──
        ['Cairo - Giza',          'T004',  7, 30,  20], // 07:30 -> 07:50
        ['Giza - Beni Suef',      'T005',  8, 15,  85], // 08:15 -> 09:40
        ['Beni Suef - Minya',     'T006', 10, 10,  95], // 10:10 -> 11:45
        ['Minya - Asyut',         'T004', 12, 15, 100], // 12:15 -> 13:55
        ['Asyut - Sohag',         'T007', 14, 25,  75], // 14:25 -> 15:40
        ['Sohag - Luxor',         'T005', 16, 10, 150], // 16:10 -> 18:40
        ['Luxor - Aswan',         'T004', 19, 10, 160], // 19:10 -> 21:50
        ['Tanta - Cairo',         'T004', 14,  0,  60],
        ['Mansoura - Tanta',      'T005', 12, 30,  55],
        ['Aswan - Luxor',         'T006',  9,  0, 160],
        ['Luxor - Cairo',         'T001', 12, 15, 420],
    ];

    let inserted = 0;
    for (const offset of daysAhead) {
        const baseDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 0, 0, 0);
        for (const [routeName, trainNum, depH, depM, durMin] of dailySchedule) {
            const routeInfo = routeMap.get(routeName);
            const train = trainMap.get(trainNum);
            if (!routeInfo || !train) continue;

            const depDate = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate(), depH, depM, 0);
            const arrDate = addMinutes(depDate, durMin);

            const didInsert = await insertJourneyIfAbsent(conn, {
                train_id: train.train_id,
                route_id: routeInfo.route_id,
                depStr: toMySqlDateTime(depDate),
                arrStr: toMySqlDateTime(arrDate),
                status: 'scheduled',
                delay_minutes: 0,
                actualArrStr: null,
            });
            if (didInsert) inserted++;
        }
    }
    return inserted;
}

async function printSummary(conn) {
    const [[stationRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM station');
    const [[routeRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM route');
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

    console.log('\n=== ROUTE NETWORK SEED SUMMARY ===');
    console.log(`Stations: ${stationRow.cnt} | Routes: ${routeRow.cnt}`);
    console.log('\nJourneys by status:');
    console.table(statusCounts);
    console.log('Average historical delay per route (completed journeys):');
    console.table(delayByRoute);
    console.log('Delay pattern sanity check — Rush hour vs Off-peak:');
    console.table(rushCheck);
    console.log('Delay pattern sanity check — Summer vs Non-summer:');
    console.table(seasonCheck);
}

(async () => {
    const daysAheadCount = parseDaysAheadArg();
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const cityToId = await ensureStations(conn);
        const trainMap = await ensureTrainsAndSeats(conn);
        const routeMap = await ensureRoutes(conn, cityToId);
        const histInserted = await seedHistoricalJourneys(conn, routeMap, trainMap);
        const futInserted = await seedFutureScheduledJourneys(conn, routeMap, trainMap, daysAheadCount);
        await conn.commit();

        console.log(`Seed complete (days-ahead=${daysAheadCount}): +${histInserted} historical journeys, +${futInserted} scheduled journeys.`);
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
