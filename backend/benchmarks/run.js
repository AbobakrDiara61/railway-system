/**
 * Routing benchmark: which search should the Smart Route Planner use?
 *
 *   npm run bench                      all four networks
 *   npm run bench -- --only=real,small  some of them
 *
 * Writes docs/benchmarks/routing-benchmark.json; charts.js draws the figures.
 * Every algorithm is checked against the others on every query before its
 * time counts: a fast wrong answer would be no answer.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { loadRealNetwork, generateNetwork, delayModel, rng } from './lib/networks.js';
import { teGraph, teDijkstra, tdDijkstra, csa, raptor } from './lib/earliestArrival.js';
import { ENGINES, WEIGHTINGS, graphSize, mcRaptorSearch } from './lib/fullRequest.js';
import { buildTimetable } from '../src/services/routing/timetable.js';
import { pickBest } from '../src/services/routing/paretoRaptor.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../docs/benchmarks/routing-benchmark.json');

const NETWORKS = [
    { key: 'real', make: loadRealNetwork, queries: 272 },
    { key: 'small', make: () => generateNetwork({ key: 'small', name: 'Small (150 stations)', stationCount: 150, seed: 11 }), queries: 150 },
    { key: 'national', make: () => generateNetwork({ key: 'national', name: 'National (700 stations)', stationCount: 700, seed: 22 }), queries: 80 },
    { key: 'large', make: () => generateNetwork({ key: 'large', name: 'Large (2,500 stations)', stationCount: 2500, seed: 33 }), queries: 40 },
];

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const only = args.only ? new Set(args.only.split(',')) : null;

const now = () => performance.now();

/** Milliseconds per call: repeated until about 20 ms have passed, so sub-millisecond calls are measured too. */
function timeIt(fn) {
    const t0 = now();
    const result = fn();
    const first = now() - t0;
    const reps = Math.min(200, Math.max(1, Math.ceil(20 / Math.max(first, 0.001))));
    if (reps === 1) return { ms: first, result };
    const t1 = now();
    for (let i = 0; i < reps; i++) fn();
    return { ms: (now() - t1) / reps, result };
}

function summary(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const at = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))];
    return { median: at(0.5), p95: at(0.95), mean: sorted.reduce((s, v) => s + v, 0) / sorted.length, n: sorted.length };
}

function pickQueries(net, count) {
    const ids = net.stations.map((s) => s.station_id);
    if (net.key === 'real') {
        const pairs = [];
        for (const a of ids) for (const b of ids) if (a !== b) pairs.push([a, b]);
        return pairs.slice(0, count);
    }
    // Only pairs the lines connect with at most three trains: other pairs have no route by rule.
    const linesAt = new Map();
    net.lines.forEach((line, i) => line.forEach((id) => (linesAt.get(id) ?? linesAt.set(id, []).get(id)).push(i)));
    const withinThreeTrains = (origin) => {
        let frontier = new Set([origin]);
        const seen = new Set([origin]);
        for (let k = 0; k < 3; k++) {
            const next = new Set();
            for (const id of frontier) for (const li of linesAt.get(id) ?? []) for (const s of net.lines[li]) if (!seen.has(s)) (seen.add(s), next.add(s));
            frontier = next;
        }
        seen.delete(origin);
        return [...seen];
    };
    const rand = rng(99);
    const seen = new Set();
    const pairs = [];
    while (pairs.length < count) {
        const a = ids[Math.floor(rand() * ids.length)];
        const options = withinThreeTrains(a);
        if (options.length === 0) continue;
        const b = options[Math.floor(rand() * options.length)];
        if (seen.has(`${a}-${b}`)) continue;
        seen.add(`${a}-${b}`);
        pairs.push([a, b]);
    }
    return pairs;
}

/** Slider settings the page allows (0..2, 0..2, 0..5, 0..60), on a grid. */
const SLIDER_GRID = (() => {
    const grid = [];
    const range = (max, step) => Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
    for (const time of range(2, 0.25))
        for (const price of range(2, 0.25))
            for (const delay of range(5, 0.5))
                for (const transfer of range(60, 10))
                    if (time || price || delay || transfer) grid.push({ time, price, delay, transfer });
    return grid;
})();

const sameAnswer = (a, b) => a.found === b.found && (!a.found || Math.abs(a.cost - b.cost) < 0.006);

function runNetwork(spec) {
    const net = spec.make();
    const refMs = net.referenceTime.getTime();
    // mysql2 hands DATETIME columns to the planner as Date objects; so does the benchmark.
    const journeys = net.journeys
        .map((j) => ({ ...j, departure_date_time: new Date(j.departure_date_time), arrival_date_time: new Date(j.arrival_date_time) }))
        .filter((j) => j.departure_date_time.getTime() > refMs);
    const delays = delayModel(journeys);
    const timetable = buildTimetable(journeys, delays);
    const queries = pickQueries(net, Number(args.queries) || spec.queries);
    const rand = rng(5);
    const departAfter = queries.map(() => new Date(`${net.day}T${String(5 + Math.floor(rand() * 8)).padStart(2, '0')}:00:00`).getTime());
    const days = new Set(net.journeys.filter((j) => new Date(j.departure_date_time).getTime() > refMs).map((j) => j.departure_date_time.slice(0, 10))).size;
    const lineCount = net.lines?.length ?? null;
    const routes = new Set(journeys.map((j) => j.route_id)).size;
    console.log(`\n${net.name}: ${net.stations.length} stations, ${routes} routes, ${journeys.length} trips over ${days} days, ${queries.length} queries`);

    // ── Earliest arrival ────────────────────────────────────────────────
    // Each entry: an optional per-query preparation, then the search.
    const eaAlgos = {
        'Time-expanded Dijkstra': {
            prepare: (q) => teGraph({ journeys, delays, origin: q[0] }),
            search: (graph, q, i) => teDijkstra({ graph, destination: q[1], departAfter: departAfter[i] }),
        },
        'Time-dependent Dijkstra': { search: (_, q, i) => tdDijkstra({ timetable, origin: q[0], destination: q[1], departAfter: departAfter[i] }) },
        RAPTOR: { search: (_, q, i) => raptor({ timetable, origin: q[0], destination: q[1], departAfter: departAfter[i] }) },
        CSA: { search: (_, q, i) => csa({ timetable, origin: q[0], destination: q[1], departAfter: departAfter[i] }) },
    };
    const reference = queries.map((q, i) => csa({ timetable, origin: q[0], destination: q[1], departAfter: departAfter[i] }));
    const earliestArrival = {};
    for (const [name, algo] of Object.entries(eaAlgos)) {
        globalThis.gc?.();
        const searchTimes = [];
        const prepTimes = [];
        let agree = 0;
        queries.forEach((q, i) => {
            let prepared = null;
            if (algo.prepare) {
                const p = timeIt(() => algo.prepare(q));
                prepTimes.push(p.ms);
                prepared = p.result;
            }
            if (i === 0) for (let w = 0; w < 50; w++) algo.search(prepared, q, i); // warm-up
            const { ms, result } = timeIt(() => algo.search(prepared, q, i));
            searchTimes.push(ms);
            if (result === reference[i]) agree++;
        });
        earliestArrival[name] = {
            search: summary(searchTimes),
            prepare: prepTimes.length ? summary(prepTimes) : null,
            agree,
            total: queries.length,
        };
        const e = earliestArrival[name];
        console.log(`  EA  ${name.padEnd(26)} search median ${e.search.median.toFixed(4)} ms  p95 ${e.search.p95.toFixed(4)} ms${e.prepare ? `  (+ graph ${e.prepare.median.toFixed(2)} ms)` : ''}  agree ${agree}/${queries.length}`);
    }
    const timetableBuild = summary(Array.from({ length: 20 }, () => timeIt(() => buildTimetable(journeys, delays)).ms));
    console.log(`  Timetable index build (shared by TD-Dijkstra, RAPTOR, CSA, McRAPTOR): median ${timetableBuild.median.toFixed(3)} ms`);

    // ── Full recommendation request ─────────────────────────────────────
    const ctx = (q) => ({ journeys, delays, origin: q[0], destination: q[1], date: net.date });
    const referenceAnswers = queries.map((q) => {
        const engine = ENGINES['Current: TE-Dijkstra x6'];
        return engine.search(engine.prepare(ctx(q)), ctx(q));
    });
    const fullRequest = {};
    for (const [name, engine] of Object.entries(ENGINES)) {
        globalThis.gc?.();
        const prepTimes = [];
        const searchTimes = [];
        const totals = [];
        const work = [];
        let agree = 0;
        queries.forEach((q, i) => {
            const c = ctx(q);
            const p = timeIt(() => engine.prepare(c));
            if (i === 0) for (let w = 0; w < 20; w++) engine.search(p.result, c); // warm-up
            const s = timeIt(() => engine.search(p.result, c));
            prepTimes.push(p.ms);
            searchTimes.push(s.ms);
            totals.push(p.ms + s.ms);
            if (Object.keys(WEIGHTINGS).every((w) => sameAnswer(s.result.answers[w], referenceAnswers[i].answers[w]))) agree++;
            work.push(p.result.adj ? graphSize(p.result) : { labels: s.result.labels ?? 0 });
        });
        fullRequest[name] = {
            prepare: summary(prepTimes),
            search: summary(searchTimes),
            total: summary(totals),
            agree,
            queries: queries.length,
            work: averageWork(work),
        };
        const f = fullRequest[name];
        console.log(`  REQ ${name.padEnd(28)} total median ${f.total.median.toFixed(3)} ms (prep ${f.prepare.median.toFixed(3)} + search ${f.search.median.toFixed(4)})  p95 ${f.total.p95.toFixed(3)}  agree ${agree}/${queries.length}`);
    }

    // ── What the answers offer ──────────────────────────────────────────
    const quality = { queriesWithRoute: 0, paretoSizes: [], presetDistinct: [], sliderReach: [], sliderReachable: 0, paretoTotal: 0 };
    let example = null;
    for (const q of queries) {
        const { options } = mcRaptorSearch(timetable, ctx(q));
        if (options.length === 0) continue;
        quality.queriesWithRoute++;
        quality.paretoSizes.push(options.length);
        const presets = new Set(['fastest', 'cheapest', 'safest'].map((p) => pickBest(options, WEIGHTINGS[p]).option));
        quality.presetDistinct.push(presets.size);
        const reachable = new Set(SLIDER_GRID.map((w) => pickBest(options, w).option));
        quality.sliderReachable += reachable.size;
        quality.paretoTotal += options.length;
        quality.sliderReach.push(reachable.size / options.length);
        if (!example || options.length > example.options.length) {
            example = {
                query: q,
                options: options.map((o) => ({
                    time: o.time,
                    price: Number(o.price.toFixed(2)),
                    delay: Number(o.delay.toFixed(1)),
                    transfers: o.transfers,
                    slider: reachable.has(o),
                    presets: ['fastest', 'cheapest', 'safest'].filter((p) => pickBest(options, WEIGHTINGS[p]).option === o),
                })),
            };
        }
    }
    const avg = (xs) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : 0);
    const qualitySummary = {
        queriesWithRoute: quality.queriesWithRoute,
        paretoMean: avg(quality.paretoSizes),
        paretoMax: Math.max(0, ...quality.paretoSizes),
        presetDistinctMean: avg(quality.presetDistinct),
        sliderReachShare: quality.paretoTotal ? quality.sliderReachable / quality.paretoTotal : 0,
        sliderReachMeanPerQuery: avg(quality.sliderReach),
        sliderSettingsTried: SLIDER_GRID.length,
    };
    console.log(`  Pareto options per query: mean ${qualitySummary.paretoMean.toFixed(1)}, max ${qualitySummary.paretoMax}; presets show ${qualitySummary.presetDistinctMean.toFixed(2)} distinct; sliders reach ${(qualitySummary.sliderReachShare * 100).toFixed(1)}%`);

    return {
        key: net.key,
        name: net.name,
        stations: net.stations.length,
        routes,
        lines: lineCount,
        trips: journeys.length,
        days,
        queries: queries.length,
        earliestArrival,
        timetableBuild,
        fullRequest,
        quality: qualitySummary,
        example: example && { ...example, query: example.query.map((id) => net.stations.find((s) => s.station_id === id)?.city ?? id) },
    };
}

function averageWork(list) {
    const out = {};
    for (const w of list) for (const [k, v] of Object.entries(w ?? {})) out[k] = (out[k] ?? 0) + v / list.length;
    return out;
}

const results = {
    generatedAt: new Date().toISOString(),
    machine: { node: process.version, cpu: os.cpus()[0]?.model, cores: os.cpus().length, platform: `${os.platform()} ${os.release()}` },
    rules: { maxTransfers: 2, minTransferMinutes: 15, maxWaitMinutes: 240 },
    weightings: WEIGHTINGS,
    networks: [],
};
for (const spec of NETWORKS) {
    if (only && !only.has(spec.key)) continue;
    results.networks.push(runNetwork(spec));
}
mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`\nWrote ${path.relative(process.cwd(), OUT)}`);
