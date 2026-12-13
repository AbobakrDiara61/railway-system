/**
 * Timetables for the routing benchmark: the demo database snapshot and
 * generated networks shaped like Egypt's (a long Nile-valley line plus a
 * dense Delta), all in the row format loadNetworkFromDb returns.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Small seeded generator (mulberry32), so every run builds the same network. */
export function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const pad2 = (n) => String(n).padStart(2, '0');
const localIso = (d) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:00`;

/**
 * Expected delay in minutes, the same for every algorithm: longer and
 * rush-hour trips are later, plus seeded noise. (The app asks its AI model.)
 */
export function delayModel(journeys, seed = 7) {
    const rand = rng(seed);
    const delays = new Map();
    for (const j of journeys) {
        const hour = new Date(j.departure_date_time).getHours();
        const rush = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 18) ? 6 : 0;
        delays.set(j.journey_id, Number((3 + 0.02 * Number(j.distance_km) + rush + rand() * 8).toFixed(1)));
    }
    return delays;
}

export function loadRealNetwork() {
    const data = JSON.parse(readFileSync(path.join(here, '../data/real-network.json'), 'utf8'));
    return {
        name: 'Real (demo DB)',
        key: 'real',
        stations: data.stations,
        journeys: data.journeys,
        referenceTime: new Date(data.referenceTime),
        date: '2026-12-16',
        day: '2026-12-16',
    };
}

/**
 * A generated network in the app's data model, where a journey runs one route
 * straight from its origin to its destination. A real train with stops is
 * therefore one trip per pair of its stops (board at any stop, leave at any
 * later one), all with the timings of that train run.
 *
 * Stations: 40% in a wide Delta, 60% along a narrow Nile valley. Every 25th
 * station is a hub; each station belongs to its nearest hub, and each hub's
 * stations are split into five local lines leaving it. Express lines join
 * runs of eight hubs along the country (overlapping by four). A trip with a
 * local train, an express and another local train, so at most two changes,
 * links most stations; distant pairs need more and have no route.
 */
export function generateNetwork({ key, name, stationCount, seed, startDay = '2027-03-01' }) {
    const rand = rng(seed);
    const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

    const stations = [];
    for (let i = 0; i < stationCount; i++) {
        const delta = rand() < 0.4;
        const y = delta ? 800 + rand() * 200 : rand() * 800;
        const x = delta ? (rand() - 0.5) * 240 * ((y - 780) / 220) : gauss() * 15;
        stations.push({ station_id: i + 1, station_name: `Station ${i + 1}`, city: `City ${i + 1}`, x, y });
    }
    const dist = (a, b) => Math.max(8, Math.hypot(a.x - b.x, a.y - b.y) * 1.15);

    const hubs = stations.filter((_, i) => i % 25 === 0);
    const lines = [];
    // Local lines: each hub's stations, by direction then distance from the hub
    const members = new Map(hubs.map((h) => [h, []]));
    for (const s of stations) {
        if (hubs.includes(s)) continue;
        let best = hubs[0];
        for (const h of hubs) if (dist(s, h) < dist(s, best)) best = h;
        members.get(best).push(s);
    }
    for (const [hub, list] of members) {
        const angle = (s) => Math.atan2(s.y - hub.y, s.x - hub.x);
        list.sort((a, b) => angle(a) - angle(b));
        const per = Math.max(1, Math.ceil(list.length / 5));
        for (let i = 0; i < list.length; i += per) {
            const sector = list.slice(i, i + per).sort((a, b) => dist(hub, a) - dist(hub, b));
            lines.push({ stops: [hub, ...sector], express: false });
        }
    }
    // Express lines along the country
    const byY = [...hubs].sort((a, b) => a.y - b.y);
    for (let i = 0; i < byY.length - 1; i += 4) lines.push({ stops: byY.slice(i, i + 8), express: true });

    const journeys = [];
    let routeId = 0;
    let journeyId = 0;
    let trainId = 0;
    const start = new Date(`${startDay}T00:00:00`);
    for (const line of lines) {
        for (const stops of [line.stops, [...line.stops].reverse()]) {
            const runs = line.express ? 6 : 4;
            // One route per stop pair of this direction
            const routeOf = new Map();
            for (let i = 0; i < stops.length; i++)
                for (let j = i + 1; j < stops.length; j++) routeOf.set(`${i}-${j}`, ++routeId);
            for (let r = 0; r < runs; r++) {
                trainId += 1;
                const speed = line.express ? 100 : 60 + rand() * 20;
                const times = [start.getTime() + (5 * 60 + Math.floor(rand() * 15 * 12) * 5) * 60_000];
                const km = [0];
                for (let i = 1; i < stops.length; i++) {
                    const d = dist(stops[i - 1], stops[i]);
                    km.push(km[i - 1] + d);
                    times.push(times[i - 1] + Math.round((d / speed) * 60 + 3) * 60_000);
                }
                for (let i = 0; i < stops.length; i++) {
                    for (let j = i + 1; j < stops.length; j++) {
                        const from = stops[i];
                        const to = stops[j];
                        journeyId += 1;
                        journeys.push({
                            journey_id: journeyId,
                            train_id: trainId,
                            route_id: routeOf.get(`${i}-${j}`),
                            departure_date_time: localIso(new Date(times[i])),
                            arrival_date_time: localIso(new Date(times[j])),
                            status: 'scheduled',
                            train_number: `${line.express ? 'X' : 'L'}${trainId}`,
                            train_type: line.express ? 'express' : 'regular',
                            train_status: 'active',
                            route_name: `${from.city} - ${to.city}`,
                            origin_station_id: from.station_id,
                            destination_station_id: to.station_id,
                            distance_km: Math.round(km[j] - km[i]),
                            origin_station_name: from.station_name,
                            origin_city: from.city,
                            destination_station_name: to.station_name,
                            destination_city: to.city,
                            available_seats: 20,
                        });
                    }
                }
            }
        }
    }
    return {
        key,
        name,
        stations,
        journeys,
        lines: lines.map((l) => l.stops.map((s) => s.station_id)),
        referenceTime: new Date(start.getTime() - 3_600_000),
        date: startDay,
        day: startDay,
    };
}
