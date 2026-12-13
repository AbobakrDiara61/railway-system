/**
 * Draws the benchmark figures (SVG) from docs/benchmarks/routing-benchmark.json.
 *   npm run bench:charts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/benchmarks');
const data = JSON.parse(readFileSync(path.join(dir, 'routing-benchmark.json'), 'utf8'));

// Reference categorical palette, light mode, fixed slot order
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const INK = '#191919';
const INK2 = '#666666';
const GRID = '#e6e6e6';
const FONT = 'font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif"';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const fmt = (ms) => (ms >= 100 ? `${ms.toFixed(0)} ms` : ms >= 10 ? `${ms.toFixed(1)} ms` : ms >= 1 ? `${ms.toFixed(2)} ms` : ms >= 0.01 ? `${ms.toFixed(3)} ms` : `${(ms * 1000).toFixed(1)} µs`);

/**
 * Horizontal bars on a log axis, grouped by network: median bar, whisker to p95.
 * groups: [{ title, rows: [{ label, median, p95, note }] }]
 */
function logBars({ title, subtitle, groups, labels, min, max, file, labelWidth = 230 }) {
    const width = 900;
    const left = labelWidth + 20;
    const right = width - 150;
    const rowH = 24;
    const top = 78;
    let y = top;
    const lmin = Math.log10(min);
    const lmax = Math.log10(max);
    const x = (v) => left + ((Math.log10(Math.max(v, min)) - lmin) / (lmax - lmin)) * (right - left);
    const body = [];
    for (const g of groups) {
        body.push(`<text x="20" y="${y + 14}" ${FONT} font-size="13" font-weight="700" fill="${INK}">${esc(g.title)}</text>`);
        y += 22;
        g.rows.forEach((r, i) => {
            const cy = y + rowH / 2;
            const color = SERIES[labels.indexOf(r.label)];
            body.push(`<text x="${left - 10}" y="${cy + 4}" text-anchor="end" ${FONT} font-size="12" fill="${INK}">${esc(r.label)}</text>`);
            const w = Math.max(2, x(r.median) - left);
            body.push(`<path d="M${left} ${cy - 7} h${w - 4} a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -4 4 h${-(w - 4)} z" fill="${color}"><title>${esc(r.label)}: median ${fmt(r.median)}, p95 ${fmt(r.p95)}</title></path>`);
            if (r.p95 > r.median) {
                body.push(`<line x1="${x(r.median)}" x2="${x(r.p95)}" y1="${cy}" y2="${cy}" stroke="${INK2}" stroke-width="1.5"/><line x1="${x(r.p95)}" x2="${x(r.p95)}" y1="${cy - 5}" y2="${cy + 5}" stroke="${INK2}" stroke-width="1.5"/>`);
            }
            body.push(`<text x="${Math.max(x(r.p95), x(r.median)) + 8}" y="${cy + 4}" ${FONT} font-size="12" fill="${INK}">${esc(fmt(r.median))}${r.note ? `<tspan fill="${INK2}"> ${esc(r.note)}</tspan>` : ''}</text>`);
            y += rowH;
        });
        y += 10;
    }
    const ticks = [];
    for (let e = Math.ceil(lmin); e <= Math.floor(lmax); e++) {
        const v = 10 ** e;
        const tick = v >= 1000 ? `${v / 1000} s` : v >= 1 ? `${v} ms` : `${Number((v * 1000).toPrecision(1))} µs`;
        ticks.push(`<line x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${y}" stroke="${GRID}"/><text x="${x(v)}" y="${y + 16}" text-anchor="middle" ${FONT} font-size="11" fill="${INK2}">${esc(tick)}</text>`);
    }
    const height = y + 30;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
<rect width="100%" height="100%" fill="#ffffff"/>
<text x="20" y="30" ${FONT} font-size="17" font-weight="700" fill="${INK}">${esc(title)}</text>
<text x="20" y="52" ${FONT} font-size="12" fill="${INK2}">${esc(subtitle)}</text>
${ticks.join('\n')}
${body.join('\n')}
</svg>`;
    writeFileSync(path.join(dir, file), svg);
}

const nets = data.networks;
const titleOf = (n) => `${n.name.replace(/ \(.*\)/, '')} · ${n.stations.toLocaleString('en')} stations, ${n.trips.toLocaleString('en')} trips`;

// Figure 1: earliest-arrival search
const eaLabels = ['Time-expanded Dijkstra', 'Time-dependent Dijkstra', 'RAPTOR', 'CSA'];
logBars({
    title: 'Fastest-arrival search time, by algorithm',
    subtitle: 'Median per query, whisker to the 95th percentile, log scale. All four returned the same arrival on every query.',
    labels: eaLabels,
    min: 0.0001,
    max: 1000,
    file: 'fig-earliest-arrival.svg',
    groups: nets.map((n) => ({
        title: titleOf(n),
        rows: eaLabels.map((label) => {
            const r = n.earliestArrival[label];
            return { label, median: r.search.median, p95: r.search.p95, note: r.prepare ? `+ ${fmt(r.prepare.median)} graph build` : '' };
        }),
    })),
});

// Figure 2: whole request, and Figure 3: the search phase alone
const reqLabels = Object.keys(nets[0].fullRequest);
for (const [phase, file, title, subtitle] of [
    ['total', 'fig-full-request.svg', 'Whole recommendation request (fastest + cheapest + safest + custom + 2 bounds)', 'Median per request incl. preparing the timetable, whisker to the 95th percentile, log scale. All four gave the same six answers.'],
    ['search', 'fig-search-phase.svg', 'Search phase only (after the timetable is prepared)', 'Median per request, whisker to the 95th percentile, log scale.'],
]) {
    logBars({
        title,
        subtitle,
        labels: reqLabels,
        min: 0.0001,
        max: 1000,
        file,
        labelWidth: 250,
        groups: nets.map((n) => ({
            title: titleOf(n),
            rows: reqLabels.map((label) => ({ label, median: n.fullRequest[label][phase].median, p95: n.fullRequest[label][phase].p95 })),
        })),
    });
}

// Figure 4: one query's Pareto set, fare against duration
const withExample = [...nets].filter((n) => n.example).sort((a, b) => b.example.options.length - a.example.options.length)[0];
if (withExample) {
    const opts = withExample.example.options;
    const width = 900;
    const height = 460;
    const L = 80;
    const R = width - 220;
    const T = 70;
    const B = height - 60;
    const tMin = Math.min(...opts.map((o) => o.time));
    const tMax = Math.max(...opts.map((o) => o.time));
    const pMin = Math.min(...opts.map((o) => o.delay));
    const pMax = Math.max(...opts.map((o) => o.delay));
    const pad = (a, b) => (b - a || 1) * 0.12;
    const sx = (t) => L + ((t - (tMin - pad(tMin, tMax))) / (tMax - tMin + 2 * pad(tMin, tMax))) * (R - L);
    const sy = (p) => B - ((p - (pMin - pad(pMin, pMax))) / (pMax - pMin + 2 * pad(pMin, pMax))) * (B - T);
    const marks = opts.map((o) => {
        const label = `${o.time} min, EGP ${o.price}, ${o.delay} min delay, ${o.transfers} transfer(s)${o.presets.length ? ` — chosen for ${o.presets.join(', ')}` : ''}`;
        const fill = o.slider ? SERIES[0] : SERIES[1];
        const dot = `<circle cx="${sx(o.time)}" cy="${sy(o.delay)}" r="6" fill="${fill}" stroke="#ffffff" stroke-width="2"><title>${esc(label)}</title></circle>`;
        const ring = o.presets.length ? `<rect x="${sx(o.time) - 10}" y="${sy(o.delay) - 10}" width="20" height="20" transform="rotate(45 ${sx(o.time)} ${sy(o.delay)})" fill="none" stroke="${INK}" stroke-width="1.5"/><text x="${sx(o.time) + 14}" y="${sy(o.delay) - 10}" ${FONT} font-size="11" fill="${INK}">${esc(o.presets.join(', '))}</text>` : '';
        const note = `<text x="${sx(o.time) + 10}" y="${sy(o.delay) + 16}" ${FONT} font-size="10.5" fill="${INK2}">EGP ${o.price} · ${o.transfers} chg</text>`;
        return dot + ring + note;
    });
    const axis = `<line x1="${L}" x2="${R}" y1="${B}" y2="${B}" stroke="${INK2}"/><line x1="${L}" x2="${L}" y1="${T}" y2="${B}" stroke="${INK2}"/>
<text x="${(L + R) / 2}" y="${B + 40}" text-anchor="middle" ${FONT} font-size="12" fill="${INK2}">Duration (minutes) →</text>
<text x="${L - 55}" y="${(T + B) / 2}" transform="rotate(-90 ${L - 55} ${(T + B) / 2})" text-anchor="middle" ${FONT} font-size="12" fill="${INK2}">Expected delay (minutes) →</text>
<text x="${L}" y="${B + 18}" text-anchor="middle" ${FONT} font-size="11" fill="${INK2}">${tMin}</text><text x="${R - 20}" y="${B + 18}" text-anchor="middle" ${FONT} font-size="11" fill="${INK2}">${tMax}</text>
<text x="${L - 8}" y="${sy(pMin) + 4}" text-anchor="end" ${FONT} font-size="11" fill="${INK2}">${pMin}</text><text x="${L - 8}" y="${sy(pMax) + 4}" text-anchor="end" ${FONT} font-size="11" fill="${INK2}">${pMax}</text>`;
    const legend = `<g ${FONT} font-size="12" fill="${INK}">
<circle cx="${R + 30}" cy="${T + 10}" r="6" fill="${SERIES[0]}"/><text x="${R + 44}" y="${T + 14}">some slider setting picks it</text>
<circle cx="${R + 30}" cy="${T + 36}" r="6" fill="${SERIES[1]}"/><text x="${R + 44}" y="${T + 40}">no slider setting picks it</text>
<rect x="${R + 23}" y="${T + 55}" width="14" height="14" transform="rotate(45 ${R + 30} ${T + 62})" fill="none" stroke="${INK}" stroke-width="1.5"/><text x="${R + 44}" y="${T + 66}">a preset's answer</text></g>`;
    const [from, to] = withExample.example.query;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Pareto set of one query">
<rect width="100%" height="100%" fill="#ffffff"/>
<text x="20" y="30" ${FONT} font-size="17" font-weight="700" fill="${INK}">${esc(`One query's Pareto set: ${from} → ${to} (${withExample.name.replace(/ \(.*\)/, '')} network)`)}</text>
<text x="20" y="52" ${FONT} font-size="12" fill="${INK2}">${esc(`${opts.length} journeys no other journey beats on duration, fare, delay and transfers at once. Each point is labelled with its fare and changes of train.`)}</text>
${axis}
${marks.join('\n')}
${legend}
</svg>`;
    writeFileSync(path.join(dir, 'fig-pareto-example.svg'), svg);
}
console.log('Charts written to', path.relative(process.cwd(), dir));
