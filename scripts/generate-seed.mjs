#!/usr/bin/env node
// Builds docker/seed.sql: the demo data loaded on the first `docker compose up`.
//
//   node scripts/generate-seed.mjs        (writes docker/seed.sql)
//
// The script owns the static data (stations, routes, the daily timetable,
// trains, users) and checks the timetable before writing it:
//   * every leg runs every day, so a search on any upcoming day lists the
//     full timetable;
//   * a train is never on two journeys at once, and turns round for at least
//     TURNAROUND minutes between two legs;
//   * a train ends each day where its next day's work starts (train days are
//     chained into rotations, see `chainRotations`);
//   * every station is linked to Cairo Ramses by the daily hub wave (arrive
//     10:30, leave 11:15), so the route planner always finds a trip.
// Dates, statuses, delays and bookings are computed in SQL relative to the
// day the database is created (CURDATE()/NOW()).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docker', 'seed.sql');
const TURNAROUND = 40;          // minutes between two legs of the same train
const UPCOMING_DAYS = 14;       // timetable rolled out for today .. today+14
const HUB_ARRIVE = 10 * 60 + 30;
const HUB_LEAVE = 11 * 60 + 15;

// ── Deterministic pseudo-random numbers ─────────────────────────────────────
let seed = 20261214;
const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const int = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const pad = (n, w = 2) => String(n).padStart(w, '0');
const sq = (s) => `'${String(s).replace(/'/g, "''")}'`;
const hhmm = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

// ── Stations (real ENR stations, WGS84) ─────────────────────────────────────
const STATIONS = [
  [1, 'Cairo Ramses', 'Cairo', 'Cairo Governorate', 30.0626, 31.2467],
  [2, 'Alexandria Sidi Gaber', 'Alexandria', 'Alexandria Governorate', 31.2186, 29.9425],
  [3, 'Alexandria Misr Station', 'Alexandria', 'Alexandria Governorate', 31.1925, 29.905],
  [4, 'Giza', 'Giza', 'Giza Governorate', 30.0081, 31.2109],
  [5, 'Tanta', 'Tanta', 'Gharbia Governorate', 30.7865, 31.0004],
  [6, 'Mansoura', 'Mansoura', 'Dakahlia Governorate', 31.0409, 31.3785],
  [7, 'Zagazig', 'Zagazig', 'Sharqia Governorate', 30.5877, 31.502],
  [8, 'Ismailia', 'Ismailia', 'Ismailia Governorate', 30.6043, 32.2723],
  [9, 'Port Said', 'Port Said', 'Port Said Governorate', 31.2653, 32.3019],
  [10, 'Suez', 'Suez', 'Suez Governorate', 29.9668, 32.5498],
  [11, 'Beni Suef', 'Beni Suef', 'Beni Suef Governorate', 29.0661, 31.0994],
  [12, 'Minya', 'Minya', 'Minya Governorate', 28.0871, 30.7618],
  [13, 'Asyut', 'Asyut', 'Asyut Governorate', 27.1783, 31.1859],
  [14, 'Sohag', 'Sohag', 'Sohag Governorate', 26.5591, 31.6957],
  [15, 'Qena', 'Qena', 'Qena Governorate', 26.1551, 32.716],
  [16, 'Luxor', 'Luxor', 'Luxor Governorate', 25.6872, 32.6396],
  [17, 'Aswan', 'Aswan', 'Aswan Governorate', 24.0889, 32.8998],
  [18, 'Benha', 'Benha', 'Qalyubia Governorate', 30.466, 31.185],
  [19, 'Damanhour', 'Damanhour', 'Beheira Governorate', 31.0341, 30.4682],
  [20, 'Damietta', 'Damietta', 'Damietta Governorate', 31.4165, 31.8133],
  [21, 'Kafr El-Sheikh', 'Kafr El-Sheikh', 'Kafr El-Sheikh Governorate', 31.1107, 30.9388],
  [22, 'Marsa Matrouh', 'Marsa Matrouh', 'Matrouh Governorate', 31.3525, 27.2373],
];
const UPPER = new Set([4, 11, 12, 13, 14, 15, 16, 17]);
const CANAL = new Set([7, 8, 9, 10]);

// ── Routes: [outbound id, from, to, km]; the return route is id + 1 ─────────
const CORRIDORS = [
  [1, 1, 2, 208], [3, 1, 5, 93], [5, 5, 3, 115], [7, 5, 6, 57], [9, 1, 6, 140],
  [11, 1, 7, 84], [13, 7, 8, 77], [15, 8, 9, 80], [17, 1, 10, 127], [19, 1, 16, 671],
  [21, 1, 17, 879], [23, 16, 17, 208], [25, 4, 11, 115], [27, 11, 12, 123], [29, 12, 13, 128],
  [31, 13, 14, 95], [33, 14, 15, 139], [35, 15, 16, 62], [37, 1, 13, 375], [39, 8, 10, 88],
  [41, 1, 3, 208], [43, 1, 4, 12], [45, 1, 8, 125], [47, 1, 9, 205], [49, 1, 11, 124],
  [51, 1, 12, 247], [53, 1, 14, 467], [55, 1, 15, 609],
  [57, 1, 18, 48], [59, 18, 7, 35], [61, 1, 19, 160], [63, 19, 2, 60], [65, 1, 20, 200],
  [67, 6, 20, 65], [69, 1, 21, 140], [71, 5, 21, 45], [73, 3, 22, 290], [75, 1, 22, 498],
  [77, 18, 5, 45],
];
const station = Object.fromEntries(STATIONS.map((s) => [s[0], { id: s[0], name: s[1], city: s[2] }]));
const ROUTES = {};
for (const [id, a, b, km] of CORRIDORS) {
  const label = (s) => (s === 3 ? 'Alexandria Misr' : station[s].city);
  ROUTES[id] = { id, from: a, to: b, km, name: `${label(a)} - ${label(b)}` };
  ROUTES[id + 1] = { id: id + 1, from: b, to: a, km, name: `${label(b)} - ${label(a)}` };
}

// Running time: express trains average ~90 km/h on the Delta lines and slow
// down on the long Upper Egypt runs; normal trains stop everywhere (~62 km/h).
const round5 = (m) => Math.round(m / 5) * 5;
const duration = (km, type) => {
  if (type === 'N') return round5((km / 62) * 60 + 15);
  const speed = km < 300 ? 90 : km < 550 ? 78 : 72;
  return round5((km / speed) * 60 + 10);
};

// ── Daily timetable ─────────────────────────────────────────────────────────
// For each corridor: departures from its first station, departures from the
// other end, by type (E express, N normal). Both ends get the same count per
// type, so every station sends out as many trains as it receives.
const T = {
  1: { E: [['06:00', '06:00'], ['07:00', '07:00'], ['08:00', '09:00'], ['10:00', '10:30'], ['14:00', '11:00'],
           ['15:00', '13:00'], ['17:00', '14:30'], ['18:00', '16:00'], ['20:00', '18:00'], ['21:00', '19:00']],
       N: [['09:00', '05:45'], ['12:30', '12:00'], ['19:30', '17:00']] },
  41: { E: [['09:30', '07:15'], ['16:30', '15:00']] },
  3: { N: [['06:15', '06:00'], ['08:30', '07:15'], ['13:00', '12:15'], ['16:15', '15:30'], ['19:00', '18:45']],
       E: [['13:30', '17:00']] },
  5: { N: [['07:30', '08:00'], ['11:00', '13:30'], ['16:00', '18:00']] },
  7: { N: [['07:00', '06:30'], ['10:15', '09:30'], ['14:00', '13:15'], ['18:30', '17:00']] },
  9: { E: [['07:45', '06:15'], ['15:30', '16:30']], N: [['13:15', '07:00'], ['18:00', '14:30']] },
  11: { N: [['06:30', '06:45'], ['12:00', '13:00'], ['17:30', '18:15']] },
  13: { N: [['08:15', '07:00'], ['15:00', '16:00']] },
  15: { N: [['06:30', '06:00'], ['10:00', '09:30'], ['14:30', '13:00'], ['19:00', '17:30']] },
  17: { N: [['07:00', '06:00'], ['14:00', '12:30'], ['18:30', '16:00']] },
  19: { E: [['08:00', '07:00']] },
  21: { E: [['06:30', '05:30']] },
  23: { N: [['06:00', '06:30'], ['12:30', '11:00'], ['17:00', '16:30']] },
  25: { N: [['06:30', '07:00'], ['14:00', '15:30']] },
  27: { N: [['08:00', '06:00'], ['16:00', '13:30']] },
  29: { N: [['07:30', '06:15'], ['15:00', '14:00']] },
  31: { N: [['08:00', '06:00'], ['16:30', '13:00']] },
  33: { N: [['07:00', '06:30'], ['15:00', '14:00']] },
  35: { N: [['06:00', '06:30'], ['10:00', '11:30'], ['15:00', '16:00'], ['19:00', '20:00']] },
  37: { E: [['07:00', '06:00'], ['15:00', '14:30']] },
  39: { N: [['08:00', '07:30'], ['17:00', '15:00']] },
  43: { N: [['06:00', '06:45'], ['08:00', '08:45'], ['13:00', '12:00'], ['15:30', '14:30'], ['18:00', '17:00'], ['21:00', '20:00']] },
  45: { N: [['07:15', '06:45'], ['16:00', '15:30']], E: [['13:00', '18:00']] },
  47: { E: [['07:00', '06:30'], ['17:00', '16:00']] },
  49: { N: [['06:45', '06:00'], ['15:00', '13:30'], ['19:00', '17:30']] },
  51: { E: [['06:00', '06:30'], ['14:30', '15:00']] },
  53: { E: [['07:30', '07:00']] },
  55: { E: [['06:45', '07:30']] },
  57: { N: [['06:30', '06:00'], ['09:30', '08:15'], ['14:00', '12:30'], ['17:30', '16:00'], ['20:30', '19:00']] },
  59: { N: [['07:30', '09:00'], ['16:30', '18:00']] },
  61: { E: [['07:30', '06:30'], ['16:00', '15:00']] },
  63: { N: [['06:15', '07:30'], ['12:00', '13:30'], ['17:30', '19:00']] },
  65: { N: [['07:00', '06:00'], ['15:30', '14:00']] },
  67: { N: [['07:30', '06:30'], ['12:30', '10:00'], ['18:00', '16:00']] },
  69: { N: [['08:00', '06:00'], ['17:00', '14:30']] },
  71: { N: [['07:45', '06:15'], ['13:00', '10:30'], ['18:00', '16:00']] },
  73: { E: [['07:00', '07:30'], ['15:00', '15:30']], N: [['06:30', '06:00']] },
  75: { E: [['07:00', '06:30']] },
  77: { N: [['06:45', '07:30'], ['12:00', '13:30'], ['18:15', '17:45']] },
};
// Hub wave: a train from every station reaches Cairo at 10:30 and one leaves
// for every station at 11:15. [route from Cairo, type]. Aswan is overnight
// and runs in the rotations below.
const HUB = [[1, 'E'], [41, 'E'], [43, 'N'], [3, 'N'], [9, 'N'], [11, 'N'], [45, 'N'], [47, 'E'], [17, 'N'],
  [49, 'N'], [51, 'E'], [37, 'E'], [53, 'E'], [55, 'E'], [19, 'E'], [57, 'N'], [61, 'E'], [65, 'N'], [69, 'N'], [75, 'E']];

const legs = [];
const addLeg = (routeId, dep, type, tag = '') => {
  const r = ROUTES[routeId];
  legs.push({ route: r, dep, dur: duration(r.km, type), type, tag });
};
for (const [out, byType] of Object.entries(T)) {
  for (const [type, pairs] of Object.entries(byType)) {
    for (const [a, b] of pairs) { addLeg(Number(out), toMin(a), type); addLeg(Number(out) + 1, toMin(b), type); }
  }
}
for (const [out, type] of HUB) {
  const back = ROUTES[out + 1];
  addLeg(out + 1, HUB_ARRIVE - duration(back.km, type), type, 'hub');
  addLeg(out, HUB_LEAVE, type, 'hub');
}
for (const l of legs) {
  if (l.dep < 0 || l.dep + l.dur > 24 * 60 - 20)
    throw new Error(`Day leg ${l.route.name} ${hhmm(l.dep)} must depart and arrive the same day`);
}

// Greedy train assignment for one day: a departure takes the train of its
// type that has waited longest at that station, or a new train.
const days = [];
const waiting = [];
for (const leg of [...legs].sort((a, b) => a.dep - b.dep || a.route.id - b.route.id)) {
  const free = waiting
    .filter((t) => t.at === leg.route.from && t.type === leg.type && t.readyAt <= leg.dep)
    .sort((a, b) => a.readyAt - b.readyAt)[0];
  const day = free ?? { type: leg.type, legs: [], at: leg.route.from, readyAt: 0 };
  if (!free) { days.push(day); waiting.push(day); }
  day.legs.push(leg);
  day.at = leg.route.to;
  day.readyAt = leg.dep + leg.dur + TURNAROUND;
}
for (const d of days) {
  d.start = d.legs[0].route.from; d.end = d.at;
  d.first = d.legs[0].dep; d.last = d.legs.at(-1).dep + d.legs.at(-1).dur;
}

// Chain train days into rotations: day i ends where day i+1 starts, so k
// trains share a k-day rotation (train j runs day (j + d) mod k on date d).
function chainRotations(list) {
  const unused = new Set(list);
  const rotations = [];
  for (const first of list) {
    if (!unused.has(first)) continue;
    unused.delete(first);
    const rot = [first];
    let cur = first;
    while (cur.end !== first.start) {
      const next = [...unused].find((d) => d.type === cur.type && d.start === cur.end && d.first + 1440 - cur.last >= TURNAROUND);
      if (!next) throw new Error(`No train day continues from ${station[cur.end].name} (${cur.type})`);
      unused.delete(next); rot.push(next); cur = next;
    }
    rotations.push(rot);
  }
  return rotations;
}
const rotations = chainRotations(days.sort((a, b) => a.start - b.start || a.first - b.first));

// Overnight services (k = 2: out on day d, back on day d+1).
const overnight = (out, outDep, backDep, numbers) => {
  const mk = (routeId, dep) => {
    const r = ROUTES[routeId];
    return { type: 'E', night: true, legs: [{ route: r, dep: toMin(dep), dur: duration(r.km, 'E'), type: 'E', tag: 'night' }] };
  };
  return { days: [mk(out, outDep), mk(out + 1, backDep)], numbers };
};
const OVERNIGHT = [
  overnight(21, '20:00', '17:30', ['EX-2007', 'EX-2008']),             // Cairo <-> Aswan sleeper
  overnight(19, '21:00', '20:30', ['EX-2011', 'EX-2012']),             // Cairo <-> Luxor sleeper
  // Aswan's hub train: leaves Aswan the evening before to reach Cairo at 10:30
  (() => {
    const back = ROUTES[22];
    const dur = duration(back.km, 'E');
    const o = overnight(21, hhmm(HUB_LEAVE), hhmm(HUB_ARRIVE - dur + 1440), ['EX-2015', 'EX-2016']);
    o.days.reverse(); // Aswan -> Cairo first, Cairo -> Aswan the next day
    return o;
  })(),
];
// ── Trains: numbers by region, ENR-style (EX = express, RG = regional) ───────
// A rotation is named after the region most of its legs run in.
const legRegion = (l) => ([l.route.from, l.route.to].some((x) => UPPER.has(x)) ? 'upper'
  : [l.route.from, l.route.to].some((x) => CANAL.has(x)) ? 'canal' : 'delta');
const regionOf = (rot) => {
  const tally = { delta: 0, canal: 0, upper: 0 };
  for (const d of rot) for (const l of d.legs) tally[legRegion(l)] += 1;
  return Object.entries(tally).sort((a, b) => b[1] - a[1])[0][0];
};
const counters = { 'delta-E': 901, 'delta-N': 501, 'canal-E': 351, 'canal-N': 701, 'upper-E': 1901, 'upper-N': 1001 };
const FIRST = ['Mahmoud', 'Ahmed', 'Mohamed', 'Mostafa', 'Ali', 'Hassan', 'Hussein', 'Ibrahim', 'Khaled', 'Tarek', 'Sameh',
  'Ashraf', 'Hany', 'Wael', 'Ayman', 'Sherif', 'Yasser', 'Osama', 'Reda', 'Hesham', 'Emad', 'Magdy', 'Alaa', 'Walid',
  'Essam', 'Gamal', 'Nabil', 'Adel', 'Ragab', 'Sayed', 'Hamdy', 'Fathy', 'Samir', 'Kamal', 'Ehab', 'Medhat', 'Atef',
  'Fatma', 'Nagwa', 'Hanan', 'Samah', 'Abdelrahman', 'Saber', 'Farouk', 'Zakaria', 'Shawky', 'Gaber', 'Mamdouh'];
const LAST = ['Ali', 'Nabil', 'Abdelaziz', 'Ramadan', 'Shehata', 'Abdelhamid', 'Fathallah', 'Saleh', 'Badawy', 'El-Sherbiny',
  'Hegazy', 'Abdelmoneim', 'Samy', 'Fouad', 'Lotfy', 'Mansour', 'Kamal', 'Adel', 'Mostafa', 'Hamed', 'Zaki', 'Ibrahim',
  'Anwar', 'Saad', 'Hosny', 'Rashad', 'Fawzy', 'Tawfik', 'Shawky', 'Sabry', 'El-Gendy', 'Abouzeid', 'Metwally', 'Soliman',
  'Khalil', 'Darwish', 'Othman', 'Youssef', 'Salem', 'El-Masry', 'Nour', 'Ghoneim', 'Abdallah', 'Barakat', 'Radwan'];
const usedDrivers = new Set();
const driverName = () => {
  for (;;) { const n = `${pick(FIRST)} ${pick(LAST)}`; if (!usedDrivers.has(n) && n.split(' ')[0] !== n.split(' ')[1]) { usedDrivers.add(n); return n; } }
};

const RESERVED = new Set(['EX-905', 'RG-1099']); // the workshop trains below
const trains = [];   // { id, number, type, driver, status }
const legRows = [];  // { legId, rotId, k, pos, route, dep, dur }
const rotTrains = []; // { rotId, j, trainId }
let rotId = 0;
const addRotation = (rotDays, numbers) => {
  rotId += 1;
  const k = rotDays.length;
  const type = rotDays[0].type;
  const region = regionOf(rotDays);
  for (let j = 0; j < k; j += 1) {
    let number = numbers?.[j];
    while (!number || RESERVED.has(number)) {
      const key = `${region}-${type}`;
      number = `${type === 'E' ? 'EX' : 'RG'}-${counters[key]}`;
      counters[key] += 2;
    }
    const t = { id: trains.length + 1, number, type: type === 'E' ? 'express' : 'normal', driver: driverName(),
      status: 'active', night: Boolean(rotDays[0].night), region };
    trains.push(t);
    rotTrains.push({ rotId, j, trainId: t.id });
  }
  rotDays.forEach((d, pos) => d.legs.forEach((l) =>
    legRows.push({ legId: legRows.length + 1, rotId, k, pos, route: l.route, dep: l.dep, dur: l.dur, tag: l.tag })));
};
const regionOrder = { delta: 0, canal: 1, upper: 2 };
rotations.sort((a, b) => regionOrder[regionOf(a)] - regionOrder[regionOf(b)] || (a[0].type > b[0].type ? 1 : -1) || a[0].first - b[0].first);
for (const rot of rotations) addRotation(rot);
for (const o of OVERNIGHT) addRotation(o.days, o.numbers);

// One normal Cairo <-> Alexandria train runs late (status 'delayed'; its
// history carries extra delay), and two trains are in the workshop.
const delayedTrain = trains.find((t) => t.type === 'normal' && legRows.some((l) =>
  rotTrains.some((rt) => rt.trainId === t.id && rt.rotId === l.rotId) && l.route.id === 1));
delayedTrain.status = 'delayed';
const maint = [
  { id: trains.length + 1, number: 'EX-905', type: 'express', driver: driverName(), status: 'maintenance' },
  { id: trains.length + 2, number: 'RG-1099', type: 'normal', driver: driverName(), status: 'maintenance' },
];
trains.push(...maint);

// Self-check: no train on two journeys at once over a 3-week window.
{
  const byTrain = new Map();
  for (let d = 0; d < 21; d += 1) {
    for (const l of legRows) {
      const j = (((l.pos - d) % l.k) + l.k) % l.k;
      const tId = rotTrains.find((rt) => rt.rotId === l.rotId && rt.j === j).trainId;
      const s = d * 1440 + l.dep;
      if (!byTrain.has(tId)) byTrain.set(tId, []);
      byTrain.get(tId).push([s, s + l.dur, l.route]);
    }
  }
  for (const [tId, list] of byTrain) {
    list.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < list.length; i += 1) {
      if (list[i][0] < list[i - 1][1] + TURNAROUND) throw new Error(`Train ${tId} overlaps: ${list[i - 1][2].name} / ${list[i][2].name}`);
      if (list[i][2].from !== list[i - 1][2].to) throw new Error(`Train ${tId} jumps from ${list[i - 1][2].name} to ${list[i][2].name}`);
    }
  }
}

// ── Users ───────────────────────────────────────────────────────────────────
const STAFF_HASH = '$2b$10$aZoLs6qjxmrlUt2gPwWySejEsazzpFaJ.UUJkEOOxayl0C1uPNPa6';     // Admin123!
const PAX_HASH = '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre';       // Passenger123!
const GOV = { Cairo: '01', Alexandria: '02', 'Port Said': '03', Suez: '04', Damietta: '11', Mansoura: '12', Zagazig: '13',
  Benha: '14', 'Kafr El-Sheikh': '15', Tanta: '16', Damanhour: '18', Ismailia: '19', Giza: '21', 'Beni Suef': '22',
  Minya: '24', Asyut: '25', Sohag: '26', Qena: '27', Aswan: '28', Luxor: '29', 'Marsa Matrouh': '33' };
const STREETS = {
  Cairo: ['Ramses Street', 'Abbas El Akkad Street', 'Makram Ebeid Street', 'El Merghany Street', 'Shubra Street', 'Talaat Harb Street', 'El Thawra Street', 'Gesr El Suez Street'],
  Alexandria: ['El Horreya Road', 'Fouad Street', 'Abou Qir Street', 'Mostafa Kamel Street', 'El Geish Road', 'Sidi Gaber Street'],
  Giza: ['Haram Street', 'Faisal Street', 'Mourad Street', 'El Tahrir Street', 'Sudan Street'],
  Tanta: ['El Bahr Street', 'El Galaa Street', 'Saeed Street'], Mansoura: ['Saad Zaghloul Street', 'El Gomhoreya Street', 'El Geish Street'],
  Zagazig: ['El Qawmeya Street', 'Farouk Street'], Ismailia: ['Mohamed Ali Street', 'Sultan Hussein Street'],
  'Port Said': ['El Gomhoreya Street', 'Mohamed Mahmoud Street'], Suez: ['El Geish Street', 'Port Tawfik Road'],
  'Beni Suef': ['Abdel Salam Aref Street', 'El Corniche Street'], Minya: ['Taha Hussein Street', 'Corniche El Nile'],
  Asyut: ['El Gomhoreya Street', 'Yousry Ragheb Street'], Sohag: ['El Gomhoreya Street', 'Corniche El Nile'],
  Qena: ['El Gomhoreya Street', 'El Mahatta Street'], Luxor: ['Corniche El Nile', 'Television Street', 'El Mahatta Street'],
  Aswan: ['Abtal El Tahrir Street', 'Corniche El Nile', 'El Souq Street'], Benha: ['Farid Nada Street', 'El Mahatta Street'],
  Damanhour: ['Abdel Salam El Shazly Street', 'El Gomhoreya Street'], Damietta: ['Corniche El Nile', 'El Galaa Street'],
  'Kafr El-Sheikh': ['El Geish Street', 'Shaker El Gohary Street'], 'Marsa Matrouh': ['Alexandria Street', 'El Galaa Street'],
};
const CITY_WEIGHT = [['Cairo', 16], ['Alexandria', 10], ['Giza', 8], ['Tanta', 4], ['Mansoura', 4], ['Zagazig', 3], ['Ismailia', 2],
  ['Port Said', 2], ['Suez', 2], ['Beni Suef', 2], ['Minya', 2], ['Asyut', 3], ['Sohag', 2], ['Qena', 1], ['Luxor', 3], ['Aswan', 3],
  ['Benha', 2], ['Damanhour', 2], ['Damietta', 2], ['Kafr El-Sheikh', 1], ['Marsa Matrouh', 1]];
const weightedCity = () => {
  let r = rand() * CITY_WEIGHT.reduce((s, [, w]) => s + w, 0);
  for (const [c, w] of CITY_WEIGHT) { r -= w; if (r < 0) return c; }
  return 'Cairo';
};
const MALE = ['Ahmed', 'Mohamed', 'Mahmoud', 'Omar', 'Youssef', 'Mostafa', 'Karim', 'Khaled', 'Hassan', 'Amr', 'Ali', 'Ziad',
  'Seif', 'Tamer', 'Sherif', 'Islam', 'Abdelrahman', 'Hazem', 'Bassem', 'Marwan', 'Hossam', 'Ehab', 'Ramy', 'Adham', 'Fady',
  'Mina', 'Peter', 'Kirollos', 'Hesham', 'Waleed', 'Ibrahim', 'Nader', 'Yehia', 'Moataz', 'Shady'];
const FEMALE = ['Mona', 'Nour', 'Mariam', 'Salma', 'Aya', 'Rana', 'Yasmin', 'Habiba', 'Farida', 'Malak', 'Hana', 'Nada', 'Dina',
  'Reem', 'Sara', 'Menna', 'Shahd', 'Heba', 'Eman', 'Esraa', 'Rawan', 'Laila', 'Nesma', 'Doaa', 'Marina', 'Mirna', 'Christine',
  'Ola', 'Asmaa', 'Radwa', 'Basma', 'Nermeen'];
const SURNAMES = ['Ibrahim', 'Abdelrahman', 'Salah', 'Adel', 'Mansour', 'Tarek', 'Kamal', 'Samir', 'El-Sayed', 'Fathy', 'Hassan',
  'Mahmoud', 'Gamal', 'Fawzy', 'Naguib', 'Hosny', 'Lotfy', 'Ezzat', 'Barakat', 'Hamdy', 'Soliman', 'Abdallah', 'Atef', 'Osman',
  'Zaki', 'Magdy', 'Saad', 'Hegazy', 'Galal', 'Wahba', 'Shawky', 'Ragab', 'Mostafa', 'Farag', 'Youssef', 'Girgis', 'Hanna',
  'Ashraf', 'Nasser', 'El-Masry', 'Shalaby', 'Hafez', 'Abouelela', 'Morsy', 'Emam', 'Sabry', 'Fekry', 'Lashin', 'El-Banna'];
const usedIds = new Set(['27701011234567', '28801011234567', '29901011234567', '28603150101234', '29107221201457']);
const usedEmails = new Set();
const nationalId = (birth, gov, male) => {
  for (;;) {
    const [y, m, d] = birth.split('-');
    const century = Number(y) >= 2000 ? '3' : '2';
    const serial = pad(int(0, 999), 3);
    const sex = String(male ? pick([1, 3, 5, 7, 9]) : pick([0, 2, 4, 6, 8]));
    const id = `${century}${y.slice(2)}${m}${d}${gov}${serial}${sex}${int(1, 9)}`;
    if (!usedIds.has(id)) { usedIds.add(id); return id; }
  }
};
const phone = () => `+20${pick(['10', '11', '12', '15'])}${pad(int(0, 99999999), 8)}`;
const birthDate = (minAge, maxAge) => `${2026 - int(minAge, maxAge)}-${pad(int(1, 12))}-${pad(int(1, 28))}`;

const USERS = [
  // The original demo accounts keep their ids, credentials and roles.
  { id: 1, first: 'Super', last: 'Admin', email: 'admin@rail.eg', hash: STAFF_HASH, phone: '+201000000001', birth: '1990-01-01', nid: '27701011234567', role: 'super_admin', city: 'Cairo', street: 'Ramses Square', building: '1', days: 365 },
  { id: 2, first: 'Sara', last: 'Manager', email: 'manager@rail.eg', hash: STAFF_HASH, phone: '+201000000002', birth: '1992-05-05', nid: '28801011234567', role: 'admin', city: 'Cairo', street: 'Ramses Square', building: '1', days: 330 },
  { id: 3, first: 'Ahmed', last: 'Hassan', email: 'passenger@rail.eg', hash: PAX_HASH, phone: '+201000000003', birth: '1999-09-09', nid: '29901011234567', role: 'passenger', city: 'Alexandria', street: 'El Horreya Road', building: '42', days: 240 },
  { id: 4, first: 'Omar', last: 'Farouk', email: 'omar.farouk@rail.eg', hash: STAFF_HASH, phone: '+201005551201', birth: '1986-03-15', nid: '28603150101234', role: 'admin', city: 'Cairo', street: 'Galaa Street', building: '12', days: 300 },
  { id: 5, first: 'Hoda', last: 'Mostafa', email: 'hoda.mostafa@rail.eg', hash: STAFF_HASH, phone: '+201115551202', birth: '1991-07-22', nid: '29107221201457', role: 'admin', city: 'Mansoura', street: 'El Gomhoreya Street', building: '7', days: 280 },
];
for (const u of USERS) usedEmails.add(u.email);
const addPerson = (role, opts = {}) => {
  const male = rand() < 0.55;
  let first; let last; let email;
  do {
    first = pick(male ? MALE : FEMALE); last = pick(SURNAMES);
    email = `${first}.${last}`.toLowerCase().replace(/[^a-z.]/g, '') + (opts.domain ?? '@demo.rail.eg');
  } while (usedEmails.has(email));
  usedEmails.add(email);
  const city = opts.city ?? weightedCity();
  const birth = birthDate(opts.minAge ?? 19, opts.maxAge ?? 64);
  USERS.push({ id: USERS.length + 1, first, last, email, hash: role === 'passenger' ? PAX_HASH : STAFF_HASH, phone: phone(), birth,
    nid: nationalId(birth, GOV[city], male), role, city, street: pick(STREETS[city]), building: String(int(1, 120)),
    days: opts.days, verified: opts.verified ?? 1 });
};
// Two more station managers (admins), then 70 passengers who signed up over
// the past year — more of them recently, as the service grew.
addPerson('admin', { city: 'Alexandria', minAge: 30, maxAge: 55, days: 260, domain: '@rail.eg' });
addPerson('admin', { city: 'Luxor', minAge: 30, maxAge: 55, days: 210, domain: '@rail.eg' });
for (let i = 0; i < 70; i += 1) addPerson('passenger', { days: Math.max(2, Math.round(340 * (rand() ** 1.5))) });
// Three recent sign-ups have not entered their e-mail code yet.
for (let i = 0; i < 3; i += 1) addPerson('passenger', { days: int(0, 2), verified: 0 });

// Travel companions named on multi-seat tickets (not app users).
const COMPANIONS = [];
for (let i = 0; i < 80; i += 1) {
  const male = rand() < 0.5;
  const age = rand() < 0.25 ? [4, 17] : [18, 75];
  const birth = birthDate(...age);
  COMPANIONS.push([i, `${pick(male ? MALE : FEMALE)} ${pick(SURNAMES)}`, nationalId(birth, pick(Object.values(GOV)), male)]);
}

// Popularity of each route (share of journeys that get bookings).
const popularity = (r) => {
  const ends = [r.from, r.to];
  if (ends.includes(1) && (ends.includes(2) || ends.includes(3))) return 95;
  if (ends.includes(1) && (ends.includes(16) || ends.includes(17))) return 85;
  if (ends.includes(1)) return 60;
  if (ends.some((s) => [2, 3, 16, 17].includes(s))) return 50;
  return 35;
};

// ── passenger@rail.eg: a curated history for the demo ───────────────────────
const findLeg = (routeId, wantDep) => {
  const l = legRows.find((x) => x.route.id === routeId && x.dep === toMin(wantDep));
  if (!l) throw new Error(`Curated booking: no leg on route ${routeId} at ${wantDep}`);
  return l;
};
// Upcoming: [route, day offset, departure, seats, method, cancelled, refunded, booked N days ago]
const CURATED_UP = [
  [1, 1, '07:00', 2, 'credit_card', 0, 0, 3],
  [3, 3, '08:30', 1, 'wallet', 0, 0, 2],     // Cairo -> Tanta, then
  [5, 3, '11:00', 1, 'wallet', 0, 0, 2],     // Tanta -> Alexandria Misr (a transfer trip)
  [19, 5, '08:00', 1, 'wallet', 0, 0, 6],
  [2, 8, '11:00', 1, 'cash', 0, 0, 1],
  [21, 10, '20:00', 2, 'credit_card', 1, 1, 9],
  [61, 12, '07:30', 1, 'credit_card', 0, 0, 1],
];
for (const c of CURATED_UP) findLeg(c[0], c[2]);
// Past: [route, around N days ago, seats, method, cancelled]; the nearest completed run is used.
const CURATED_PAST = [[1, 10, 1, 'credit_card', 0], [2, 24, 1, 'credit_card', 1], [23, 40, 3, 'wallet', 0],
  [20, 88, 1, 'cash', 0], [1, 123, 2, 'credit_card', 0], [43, 15, 1, 'wallet', 0], [73, 60, 2, 'credit_card', 0]];

// ── SQL ─────────────────────────────────────────────────────────────────────
const nTrainsRunning = trains.filter((t) => t.status !== 'maintenance').length;
const rowsPerDay = OVERNIGHT.length * 2 + legs.length;
const routeIds = Object.keys(ROUTES).map(Number).sort((a, b) => a - b);

const values = (rows) => rows.map((r) => `  (${r.join(', ')})`).join(',\n');

const sql = `-- ============================================================
-- Rail Egypt — demo seed data
-- GENERATED by scripts/generate-seed.mjs — edit the script, not this file.
-- Runs automatically on the FIRST \`docker compose up\` (empty volume), as
-- 02-seed.sql: after schema.sql and BEFORE migrations 004/005.
--
-- Every date is relative to the day the database is initialised
-- (CURDATE()/NOW()), so the demo always has upcoming trips, a trip history
-- and six months of bookings.
--
-- Test accounts (all verified):
--   super_admin : admin@rail.eg        / Admin123!
--   admin       : manager@rail.eg      / Admin123!
--   admin       : omar.farouk@rail.eg  / Admin123!
--   admin       : hoda.mostafa@rail.eg / Admin123!
--   passenger   : passenger@rail.eg    / Passenger123!
--   passenger   : <name>@demo.rail.eg  / Passenger123!   (${USERS.filter((u) => u.role === 'passenger').length - 1} more)
--
-- Contents:
--   ${STATIONS.length} stations, ${routeIds.length} routes (${CORRIDORS.length} corridors, both directions),
--   ${trains.length} trains (${nTrainsRunning} in service, ${maint.length} in maintenance), ${USERS.length} users.
--   Timetable: ${rowsPerDay} departures every day, rolled out for today .. today+${UPCOMING_DAYS}.
--   Cairo <-> Alexandria alone has ${legs.filter((l) => [1, 2].includes(l.route.id)).length} trains a day.
--   History: a sample of the timetable over the past 165 days (completed,
--   with delays), and bookings with tickets on past and upcoming trips.
--
-- Helper tables are named _seed_* and dropped at the end.
-- ============================================================

USE railway;

-- ── 0. Columns from migration 004 ───────────────────────────
-- This file runs before 03-migration004.sql, but the delay history and the
-- station coordinates need those columns now. Same idempotent checks as
-- migration 004, so the migration becomes a no-op afterwards.
SET @has_delay = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'journey_instance' AND COLUMN_NAME = 'delay_minutes');
SET @sql = IF(@has_delay = 0,
    'ALTER TABLE journey_instance ADD COLUMN delay_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN actual_arrival_date_time DATETIME NULL',
    'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_lat = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'station' AND COLUMN_NAME = 'latitude');
SET @sql = IF(@has_lat = 0,
    'ALTER TABLE station ADD COLUMN latitude DECIMAL(9,6) NULL, ADD COLUMN longitude DECIMAL(9,6) NULL',
    'DO 0');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Number helper 0..399 (seats, days, tickets).
DROP TABLE IF EXISTS _seed_seq;
CREATE TABLE _seed_seq (n INT PRIMARY KEY);
INSERT INTO _seed_seq (n)
WITH RECURSIVE seq AS (SELECT 0 AS n UNION ALL SELECT n + 1 FROM seq WHERE n < 399)
SELECT n FROM seq;

-- ============================================================
-- 1. Users
-- Password hashes (bcrypt): Admin123! for staff, Passenger123! for passengers.
-- National IDs follow the Egyptian format: century digit (2 = 1900s,
-- 3 = 2000s) + YYMMDD + governorate code + serial + sex digit (odd = male)
-- + check digit = 14 digits.
-- ============================================================
INSERT INTO users (user_id, first_name, last_name, email, password_hash, phone, birth_date, national_id,
                   role, city, street, building, is_verified, created_at)
VALUES
${values(USERS.map((u) => [u.id, sq(u.first), sq(u.last), sq(u.email), sq(u.hash), sq(u.phone), sq(u.birth), sq(u.nid),
    sq(u.role), sq(u.city), sq(u.street), sq(u.building), u.verified ?? 1,
    `NOW() - INTERVAL ${u.days} DAY - INTERVAL ${int(0, 1439)} MINUTE`]))};

DROP TABLE IF EXISTS _seed_names;
CREATE TABLE _seed_names (id INT PRIMARY KEY, name VARCHAR(200), national_id CHAR(14));
INSERT INTO _seed_names VALUES
${values(COMPANIONS.map(([i, n, id]) => [i, sq(n), sq(id)]))};

-- ============================================================
-- 2. Stations (real Egyptian National Railways stations; WGS84 coordinates)
-- ============================================================
INSERT INTO station (station_id, station_name, city, state, latitude, longitude) VALUES
${values(STATIONS.map(([id, n, c, s, la, lo]) => [id, sq(n), sq(c), sq(s), la.toFixed(6), lo.toFixed(6)]))};

-- ============================================================
-- 3. Routes — every corridor in both directions (odd id = outbound).
-- Distances are approximate rail kilometres. Every station has a direct
-- line to Cairo Ramses; the planner can also chain the regional lines,
-- e.g. Cairo -> Tanta -> Mansoura -> Damietta or Luxor -> Aswan.
-- ============================================================
INSERT INTO route (route_id, route_name, origin_station_id, destination_station_id, distance_km) VALUES
${values(routeIds.map((id) => { const r = ROUTES[id]; return [id, sq(r.name), r.from, r.to, r.km.toFixed(2)]; }))};

-- ============================================================
-- 4. Trains
-- EX = express, RG = regional (normal). Numbers by region: 9xx Delta and
-- Alexandria express, 5xx Delta regional, 3xx/7xx Canal, 19xx/10xx Upper
-- Egypt, 20xx the overnight sleepers. ${delayedTrain.number} is running late; EX-905
-- and RG-1099 are in the workshop.
-- Note: the Smart Route planner only uses trains with status 'active';
-- journey search (FR-07) lists every scheduled journey.
-- ============================================================
INSERT INTO train (train_id, train_number, type, driver_name, status) VALUES
${values(trains.map((t) => [t.id, sq(t.number), sq(t.type), sq(t.driver), sq(t.status)]))};

-- ============================================================
-- 5. Carriages and seats
-- Express: first (32) + business (40) + 3 x economy (48)
-- Sleepers (EX-20xx): 2 x first (32) + business (40) + 2 x economy (48)
-- Normal: business (40) + 3 x economy (48)
-- ============================================================
INSERT INTO carriage (train_id, carriage_number, class, capacity)
SELECT t.train_id, c.carriage_number, c.class, c.capacity
FROM train t
JOIN (
          SELECT 'express' AS kind, '1' AS carriage_number, 'first' AS class, 32 AS capacity
    UNION ALL SELECT 'express', '2', 'business', 40
    UNION ALL SELECT 'express', '3', 'economy',  48
    UNION ALL SELECT 'express', '4', 'economy',  48
    UNION ALL SELECT 'express', '5', 'economy',  48
    UNION ALL SELECT 'night',   '1', 'first',    32
    UNION ALL SELECT 'night',   '2', 'first',    32
    UNION ALL SELECT 'night',   '3', 'business', 40
    UNION ALL SELECT 'night',   '4', 'economy',  48
    UNION ALL SELECT 'night',   '5', 'economy',  48
    UNION ALL SELECT 'normal',  '1', 'business', 40
    UNION ALL SELECT 'normal',  '2', 'economy',  48
    UNION ALL SELECT 'normal',  '3', 'economy',  48
    UNION ALL SELECT 'normal',  '4', 'economy',  48
) c ON c.kind = CASE WHEN t.train_number LIKE 'EX-20%' THEN 'night' ELSE t.type END
ORDER BY t.train_id, c.carriage_number;

-- Same layout as carriage.repository buildSeatRows and the seat map:
-- rows of 4 — A window | B aisle | C aisle | D window (1A, 1B, ... 12D).
INSERT INTO seat (carriage_id, seat_number, seat_type)
SELECT c.carriage_id,
       CONCAT(FLOOR(q.n / 4) + 1, ELT(MOD(q.n, 4) + 1, 'A', 'B', 'C', 'D')),
       ELT(MOD(q.n, 4) + 1, 'window', 'aisle', 'aisle', 'window')
FROM carriage c
JOIN _seed_seq q ON q.n < c.capacity
ORDER BY c.carriage_id, q.n;

-- ============================================================
-- 6. Journeys
-- _seed_legs is the daily timetable: every leg runs every day. Legs are
-- grouped into rotations: a rotation of k train days is worked by k trains,
-- train j running day (j + d) mod k on date d, so each train ends the day
-- where its next day starts (overnight sleepers: out one day, back the next).
-- Rolled out over:
--   * today .. today+${UPCOMING_DAYS}        every leg, every day
--   * today-60 .. today-1     each leg every 10th day   -> recent history
--   * today-165 .. today-61   each leg every 35th day   -> older history
-- Status: future = scheduled, running now = active, past = completed.
-- Completed trips get a delay (minutes) that grows with distance, rush hour
-- (07-09, 16-19), normal trains, the delayed train and Thursdays — this is
-- what the delay heatmap fallback and the AI model learn from.
-- ============================================================
DROP TABLE IF EXISTS _seed_legs;
CREATE TABLE _seed_legs (
    leg_id  INT PRIMARY KEY,
    rot_id  INT, k INT, pos INT,      -- rotation, its length in days, this leg's train day
    route_id INT, dep TIME, dur_min INT
);
INSERT INTO _seed_legs VALUES
${values(legRows.map((l) => [l.legId, l.rotId, l.k, l.pos, l.route.id, sq(hhmm(l.dep)), l.dur]))};

DROP TABLE IF EXISTS _seed_rot_train;
CREATE TABLE _seed_rot_train (rot_id INT, j INT, train_id INT, PRIMARY KEY (rot_id, j));
INSERT INTO _seed_rot_train VALUES
${values(rotTrains.map((r) => [r.rotId, r.j, r.trainId]))};

DROP TABLE IF EXISTS _seed_days;
CREATE TABLE _seed_days (d INT PRIMARY KEY, period VARCHAR(10));
INSERT INTO _seed_days
SELECT n, 'upcoming' FROM _seed_seq WHERE n <= ${UPCOMING_DAYS}
UNION ALL
SELECT -n, 'recent' FROM _seed_seq WHERE n BETWEEN 1 AND 60
UNION ALL
SELECT -n, 'older' FROM _seed_seq WHERE n BETWEEN 61 AND 165;

INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status,
                              delay_minutes, actual_arrival_date_time)
SELECT x.train_id, x.route_id, x.dep_dt, x.arr_dt, x.status,
       IF(x.status = 'completed', x.delay, 0),
       IF(x.status = 'completed', x.arr_dt + INTERVAL x.delay MINUTE, NULL)
FROM (
    SELECT l.leg_id, rt.train_id, l.route_id, s.d,
           TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep)                             AS dep_dt,
           TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep) + INTERVAL l.dur_min MINUTE AS arr_dt,
           CASE
               WHEN TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep) > NOW() THEN 'scheduled'
               WHEN TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep) + INTERVAL l.dur_min MINUTE > NOW() THEN 'active'
               ELSE 'completed'
           END AS status,
           GREATEST(0, ROUND(
               (3 + r.distance_km * 0.035
                  + IF(t.type = 'normal', 5, 0)
                  + IF(t.status = 'delayed', 14, 0))
               * IF(HOUR(l.dep) BETWEEN 7 AND 9 OR HOUR(l.dep) BETWEEN 16 AND 19, 1.5, 1.0)
               + IF(WEEKDAY(CURDATE() + INTERVAL s.d DAY) = 3, 4, 0)
               + CAST(MOD(CRC32(CONCAT(l.leg_id, ':', s.d)), 13) AS SIGNED) - 6
           )) AS delay
    FROM _seed_legs l
    JOIN _seed_days s       ON s.period = 'upcoming'
                            OR (s.period = 'recent' AND MOD(s.d + 7200 + l.leg_id * 3, 10) = 0)
                            OR (s.period = 'older'  AND MOD(s.d + 7200 + l.leg_id * 5, 35) = 0)
    JOIN _seed_rot_train rt ON rt.rot_id = l.rot_id AND rt.j = MOD(MOD(l.pos - s.d, l.k) + l.k, l.k)
    JOIN route r            ON r.route_id = l.route_id
    JOIN train t            ON t.train_id = rt.train_id
) x
ORDER BY x.dep_dt, x.leg_id;

-- A share of the trips ran on time.
UPDATE journey_instance
SET delay_minutes = 0, actual_arrival_date_time = arrival_date_time
WHERE status = 'completed' AND MOD(CRC32(CONCAT('ontime', journey_id)), 7) = 0;

-- The trains now in the workshop ran Cairo <-> Alexandria and Cairo <-> Asyut
-- until two weeks ago; EX-905's last run and its next two trips were cancelled.
INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status,
                              delay_minutes, actual_arrival_date_time)
SELECT t.train_id, x.route_id,
       TIMESTAMP(CURDATE() - INTERVAL s.n DAY, x.dep),
       TIMESTAMP(CURDATE() - INTERVAL s.n DAY, x.dep) + INTERVAL x.dur MINUTE,
       'completed', x.delay, TIMESTAMP(CURDATE() - INTERVAL s.n DAY, x.dep) + INTERVAL (x.dur + x.delay) MINUTE
FROM (
              SELECT 'EX-905' AS num, 1 AS route_id, '09:00' AS dep, ${duration(208, 'E')} AS dur, 7 AS delay
    UNION ALL SELECT 'EX-905', 2, '13:30', ${duration(208, 'E')}, 12
    UNION ALL SELECT 'RG-1099', 37, '05:30', ${duration(375, 'N')}, 21
    UNION ALL SELECT 'RG-1099', 38, '14:30', ${duration(375, 'N')}, 26
) x
JOIN train t     ON t.train_number = x.num
JOIN _seed_seq s ON s.n BETWEEN 15 AND 160 AND MOD(s.n, 9) = 0;

UPDATE journey_instance j JOIN train t ON t.train_id = j.train_id
SET j.status = 'cancelled', j.delay_minutes = 0, j.actual_arrival_date_time = NULL
WHERE t.train_number = 'EX-905' AND j.departure_date_time = TIMESTAMP(CURDATE() - INTERVAL 18 DAY, '13:30');

INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status)
SELECT t.train_id, x.route_id, TIMESTAMP(CURDATE() + INTERVAL 2 DAY, x.dep),
       TIMESTAMP(CURDATE() + INTERVAL 2 DAY, x.dep) + INTERVAL ${duration(208, 'E')} MINUTE, 'cancelled'
FROM (SELECT 1 AS route_id, '09:00' AS dep UNION ALL SELECT 2, '13:30') x
JOIN train t ON t.train_number = 'EX-905';

-- ============================================================
-- 7. Bookings and tickets
-- Mirrors what the API writes (booking.controller / booking.repository):
--   * price per seat = MAX(10, distance_km x 0.5) (flat economy rate, C-09);
--     total_amount = seats x price per seat
--   * booking.status 'pending' while live, 'cancelled' after cancellation
--   * payment_status 'paid' for credit_card / wallet, 'pending' for cash;
--     past cash trips were settled at the station ('paid'); cancelled
--     bookings 'cancelled' (some card payments 'refunded' by an admin)
--   * ticket.status 'valid', or 'cancelled' together with its booking
-- Seats never collide on a journey: each booking takes the next block of
-- seats from a journey-specific starting point. Bookers are passengers who
-- already had an account on the booking date.
-- ============================================================
DROP TABLE IF EXISTS _seed_pop;
CREATE TABLE _seed_pop (route_id INT PRIMARY KEY, w INT);
INSERT INTO _seed_pop VALUES
${values(routeIds.map((id) => [id, popularity(ROUTES[id])]))};

DROP TABLE IF EXISTS _seed_req;
CREATE TABLE _seed_req (
    req_id       INT AUTO_INCREMENT PRIMARY KEY,
    journey_id   INT UNSIGNED NOT NULL,
    user_id      INT UNSIGNED NULL,
    h            BIGINT NOT NULL DEFAULT 0,
    n_seats      INT NOT NULL,
    method       VARCHAR(20) NOT NULL,
    cancelled    TINYINT NOT NULL DEFAULT 0,
    refunded     TINYINT NOT NULL DEFAULT 0,
    booking_date DATETIME NOT NULL
);

-- 7a. passenger@rail.eg (user 3): upcoming trips (card, wallet, cash, a
-- two-leg transfer via Tanta, a cancelled and refunded sleeper), then past ones.
INSERT INTO _seed_req (journey_id, user_id, n_seats, method, cancelled, refunded, booking_date)
SELECT j.journey_id, 3, b.n_seats, b.method, b.cancelled, b.refunded, NOW() - INTERVAL b.ago DAY
FROM (
${CURATED_UP.map((c, i) => `    ${i ? 'UNION ALL ' : '          '}SELECT ${c[0]} AS route_id, ${c[1]} AS d, '${c[2]}' AS dep, ${c[3]} AS n_seats, '${c[4]}' AS method, ${c[5]} AS cancelled, ${c[6]} AS refunded, ${c[7]} AS ago`).join('\n')}
) b
JOIN journey_instance j
  ON j.route_id = b.route_id
 AND j.departure_date_time = TIMESTAMP(CURDATE() + INTERVAL b.d DAY, b.dep)
ORDER BY b.ago DESC;

INSERT INTO _seed_req (journey_id, user_id, n_seats, method, cancelled, refunded, booking_date)
SELECT p.journey_id, 3, p.n_seats, p.method, p.cancelled, 0, p.departure_date_time - INTERVAL 4 DAY - INTERVAL 150 MINUTE
FROM (
    SELECT b.*, j.journey_id, j.departure_date_time,
           ROW_NUMBER() OVER (PARTITION BY b.route_id, b.ago ORDER BY j.departure_date_time DESC) AS rn
    FROM (
${CURATED_PAST.map((c, i) => `        ${i ? 'UNION ALL ' : '          '}SELECT ${c[0]} AS route_id, ${c[1]} AS ago, ${c[2]} AS n_seats, '${c[3]}' AS method, ${c[4]} AS cancelled`).join('\n')}
    ) b
    JOIN journey_instance j
      ON j.route_id = b.route_id AND j.status = 'completed'
     AND j.departure_date_time BETWEEN NOW() - INTERVAL (b.ago + 10) DAY AND NOW() - INTERVAL b.ago DAY
) p
WHERE p.rn = 1;

-- 7b. Bookings on EX-905's cancelled trips (cancelled with the trip).
INSERT INTO _seed_req (journey_id, h, n_seats, method, cancelled, refunded, booking_date)
SELECT j.journey_id, CRC32(CONCAT('905-', b.d, '-', b.route_id)), b.n_seats, b.method, 1, b.refunded, NOW() - INTERVAL b.ago DAY
FROM (
              SELECT 1 AS route_id, 2 AS d, 2 AS n_seats, 'credit_card' AS method, 1 AS refunded, 8 AS ago
    UNION ALL SELECT 2,  2, 1, 'wallet', 1, 4
    UNION ALL SELECT 2, -18, 1, 'cash',   0, 25
) b
JOIN train t ON t.train_number = 'EX-905'
JOIN journey_instance j
  ON j.route_id = b.route_id AND j.train_id = t.train_id AND j.status = 'cancelled'
 AND DATE(j.departure_date_time) = CURDATE() + INTERVAL b.d DAY;

-- 7c. Everyone else: deterministic pseudo-random bookings, more on the busy
-- lines (_seed_pop) and on trips in the coming days.
INSERT INTO _seed_req (journey_id, h, n_seats, method, cancelled, refunded, booking_date)
SELECT x.journey_id, x.h,
       CASE WHEN MOD(x.h >> 4, 20) < 11 THEN 1
            WHEN MOD(x.h >> 4, 20) < 16 THEN 2
            WHEN MOD(x.h >> 4, 20) < 19 THEN 3 ELSE 4 END,
       CASE WHEN MOD(x.h >> 9, 10) < 5 THEN 'credit_card'
            WHEN MOD(x.h >> 9, 10) < 8 THEN 'wallet' ELSE 'cash' END,
       IF(MOD(x.h >> 13, 100) < 8, 1, 0),
       IF(MOD(x.h >> 13, 100) < 4, 1, 0),
       LEAST(x.departure_date_time - INTERVAL MOD(x.h >> 17, 15) DAY - INTERVAL (30 + MOD(x.h >> 3, 600)) MINUTE,
             NOW() - INTERVAL (1 + MOD(x.h >> 5, 30)) HOUR)
FROM (
    SELECT j.journey_id, j.departure_date_time, k.n AS k,
           CRC32(CONCAT('bk', j.journey_id, '-', k.n)) AS h,
           MOD(CRC32(CONCAT('pick', j.journey_id, '-', k.n)), 100) AS roll,
           p.w,
           -- older history is sampled more thinly, so each sampled trip
           -- carries more bookings; upcoming trips fill up as they get closer
           CASE WHEN j.departure_date_time < NOW() - INTERVAL 60 DAY     THEN 2.4
                WHEN j.departure_date_time < NOW()                       THEN 1.3
                WHEN j.departure_date_time < NOW() + INTERVAL 3 DAY      THEN 0.4
                WHEN j.departure_date_time < NOW() + INTERVAL 7 DAY      THEN 0.2
                ELSE 0.08 END AS near
    FROM journey_instance j
    JOIN _seed_pop p ON p.route_id = j.route_id
    JOIN _seed_seq k ON k.n BETWEEN 1 AND 4
    WHERE j.status <> 'cancelled'
) x
WHERE x.roll < x.w * x.near * ELT(x.k, 0.8, 0.5, 0.3, 0.15)
ORDER BY x.journey_id, x.k;

-- Bookers: a passenger (not the demo account) whose account existed a day
-- before the booking.
DROP TABLE IF EXISTS _seed_pax;
CREATE TABLE _seed_pax AS
SELECT user_id, created_at, ROW_NUMBER() OVER (ORDER BY created_at, user_id) AS rn
FROM users WHERE role = 'passenger' AND user_id <> 3 AND is_verified = 1;
UPDATE _seed_req r
SET r.booking_date = GREATEST(r.booking_date, (SELECT MIN(created_at) FROM _seed_pax) + INTERVAL 1 DAY)
WHERE r.user_id IS NULL;
DROP TABLE IF EXISTS _seed_elig;
CREATE TABLE _seed_elig AS
SELECT q.req_id,
       (SELECT COUNT(*) FROM _seed_pax p WHERE p.created_at <= q.booking_date - INTERVAL 1 DAY) AS eligible
FROM _seed_req q WHERE q.user_id IS NULL;
UPDATE _seed_req r
JOIN _seed_elig e ON e.req_id = r.req_id
JOIN _seed_pax p ON p.rn = 1 + MOD(r.h >> 7, GREATEST(e.eligible, 1))
SET r.user_id = p.user_id;

-- Booking ids follow booking date; each request gets its seat block.
DROP TABLE IF EXISTS _seed_bk;
CREATE TABLE _seed_bk AS
SELECT r.*,
       ROW_NUMBER() OVER (ORDER BY r.booking_date, r.req_id) AS booking_id,
       SUM(r.n_seats) OVER (PARTITION BY r.journey_id ORDER BY r.req_id) - r.n_seats AS seat_offset,
       j.train_id,
       j.departure_date_time,
       GREATEST(10.00, ROUND(ro.distance_km * 0.5, 2)) AS price
FROM _seed_req r
JOIN journey_instance j ON j.journey_id = r.journey_id
JOIN route ro           ON ro.route_id = j.route_id;

-- Seats of each train ranked 0..N-1 (carriage by carriage).
DROP TABLE IF EXISTS _seed_train_seat;
CREATE TABLE _seed_train_seat AS
SELECT c.train_id, s.seat_id,
       ROW_NUMBER() OVER (PARTITION BY c.train_id ORDER BY c.carriage_number, s.seat_id) - 1 AS rnk,
       COUNT(*)     OVER (PARTITION BY c.train_id) AS total
FROM seat s
JOIN carriage c ON c.carriage_id = s.carriage_id;
ALTER TABLE _seed_train_seat ADD PRIMARY KEY (train_id, rnk);

INSERT INTO booking (booking_id, user_id, booking_date, total_amount, payment_status, payment_method,
                     payment_transaction_id, status)
SELECT b.booking_id, b.user_id, b.booking_date,
       b.n_seats * b.price,
       CASE
           WHEN b.cancelled = 1 AND b.refunded = 1 AND b.method <> 'cash' THEN 'refunded'
           WHEN b.cancelled = 1                                          THEN 'cancelled'
           WHEN b.method = 'cash' AND b.departure_date_time > NOW()      THEN 'pending'
           ELSE 'paid'
       END,
       b.method,
       CONCAT('TXN-', FLOOR(UNIX_TIMESTAMP(b.booking_date) * 1000), '-', LEFT(MD5(CONCAT('txn', b.req_id)), 6)),
       IF(b.cancelled = 1, 'cancelled', 'pending')
FROM _seed_bk b
ORDER BY b.booking_id;

-- One ticket per seat. Seat 1 carries the booker's own name and national ID;
-- further seats carry travel companions.
INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
SELECT b.booking_id, b.journey_id, ts.seat_id,
       IF(k.n = 0, u.full_name, nm.name),
       IF(k.n = 0, u.national_id, nm.national_id),
       b.price,
       IF(b.cancelled = 1, 'cancelled', 'valid')
FROM _seed_bk b
JOIN users u     ON u.user_id = b.user_id
JOIN _seed_seq k ON k.n < b.n_seats
JOIN _seed_train_seat ts
  ON ts.train_id = b.train_id
 AND ts.rnk = MOD(MOD(CRC32(CONCAT('seat', b.journey_id)), 97) + b.seat_offset + k.n, ts.total)
LEFT JOIN _seed_names nm ON nm.id = MOD(CRC32(CONCAT('pax', b.req_id)) + k.n, ${COMPANIONS.length})
ORDER BY b.booking_id, k.n;

-- passenger@rail.eg travels with his family on multi-seat bookings.
UPDATE ticket tk
JOIN booking b ON b.booking_id = tk.booking_id AND b.user_id = 3
JOIN (
    SELECT tk2.ticket_id,
           ROW_NUMBER() OVER (PARTITION BY tk2.booking_id ORDER BY tk2.ticket_id) AS pos
    FROM ticket tk2 JOIN booking b2 ON b2.booking_id = tk2.booking_id AND b2.user_id = 3
) p ON p.ticket_id = tk.ticket_id
SET tk.passenger_name        = ELT(p.pos, 'Ahmed Hassan',   'Laila Hassan',   'Omar Ahmed Hassan'),
    tk.passenger_national_id = ELT(p.pos, '29901011234567', '30002140201563', '31508060200847')
WHERE p.pos <= 3;

-- ── Clean up helper tables ──────────────────────────────────
DROP TABLE IF EXISTS _seed_train_seat;
DROP TABLE IF EXISTS _seed_bk;
DROP TABLE IF EXISTS _seed_elig;
DROP TABLE IF EXISTS _seed_pax;
DROP TABLE IF EXISTS _seed_req;
DROP TABLE IF EXISTS _seed_pop;
DROP TABLE IF EXISTS _seed_days;
DROP TABLE IF EXISTS _seed_rot_train;
DROP TABLE IF EXISTS _seed_legs;
DROP TABLE IF EXISTS _seed_names;
DROP TABLE IF EXISTS _seed_seq;
`;

writeFileSync(OUT, sql);
const perRoute = (id) => legs.filter((l) => l.route.id === id).length;
console.log(`Wrote ${path.relative(process.cwd(), OUT)}`);
console.log(`  ${STATIONS.length} stations, ${routeIds.length} routes, ${trains.length} trains (${rotations.length + OVERNIGHT.length} rotations), ${USERS.length} users`);
console.log(`  ${rowsPerDay} departures a day; Cairo->Alexandria ${perRoute(1)}, Alexandria->Cairo ${perRoute(2)}`);
console.log(`  delayed train ${delayedTrain.number}; longest rotation ${Math.max(...rotations.map((r) => r.length))} days`);
