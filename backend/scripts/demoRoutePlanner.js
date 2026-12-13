/**
 * Demo script verifying the Phase 2 Routing Engine against the seeded MySQL DB.
 * Usage:
 *   cd backend && node scripts/demoRoutePlanner.js
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

import pool from '../src/config/db.js';
import {
    recommendRoutesFromDb,
    loadNetworkFromDb,
    planRoutes,
} from '../src/services/routePlanner.service.js';

// The API returns ISO (UTC) timestamps; travellers read local time
const localTime = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function formatRouteLine(label, route) {
    if (!route?.found) return `  [${label}] No valid route found`;
    const legs = route.segments
        .map(
            (s) =>
                `${s.from_city}->${s.to_city} (#${s.journey_id} ${s.train_number}, ` +
                `${localTime(s.departure)}-${localTime(s.arrival)}, EGP ${s.price}, delay ~${s.expected_delay}m)`
        )
        .join('  ==>  ');
    const t = route.totals;
    return (
        `  [${label.toUpperCase()}] time=${t.total_time_minutes}m (wait=${t.wait_time_minutes}m) | ` +
        `price=EGP ${t.total_price} | delay=${t.expected_delay_minutes}m | transfers=${t.transfers}\n` +
        `     Path: ${legs}\n` +
        `     Why:  ${route.explanation}`
    );
}

(async () => {
    try {
        console.log('\n=== DEMO 1: Cairo -> Aswan (Fastest vs Cheapest vs Safest) ===');
        const aswanRes = await recommendRoutesFromDb({
            originInput: 'Cairo',
            destinationInput: 'Aswan',
            priority: 'fastest',
        });
        console.log(`Delay source: ${aswanRes.delaySource} (fallback: ${aswanRes.fallbackReason || 'none'})`);
        console.log(`Trace steps (fastest): ${aswanRes.trace.steps.length} (truncated=${aswanRes.trace.truncated})`);
        console.log(formatRouteLine('fastest', aswanRes.recommendations.fastest));
        console.log(formatRouteLine('cheapest', aswanRes.recommendations.cheapest));
        console.log(formatRouteLine('safest', aswanRes.recommendations.safest));

        console.log('\n=== DEMO 2: Cairo -> Luxor (Fastest vs Cheapest vs Safest) ===');
        const luxorRes = await recommendRoutesFromDb({
            originInput: 'Cairo',
            destinationInput: 'Luxor',
            priority: 'fastest',
        });
        console.log(`Delay source: ${luxorRes.delaySource}`);
        console.log(formatRouteLine('fastest', luxorRes.recommendations.fastest));
        console.log(formatRouteLine('cheapest', luxorRes.recommendations.cheapest));
        console.log(formatRouteLine('safest', luxorRes.recommendations.safest));

        console.log('\n=== DEMO 3: Impossible / Tight Connection Rejected ===');
        const { stations, journeys } = await loadNetworkFromDb();
        // Keep only Cairo->Asyut (#12:00 arr) and the tight/impossible Asyut->Aswan trains (12:10 and 11:45),
        // excluding the valid 12:30 Asyut->Aswan and direct Cairo->Aswan trains to prove rejection.
        const excludedIds = journeys
            .filter(
                (j) =>
                    j.route_name === 'Cairo - Aswan' ||
                    (j.route_name === 'Asyut - Aswan' && new Date(j.departure_date_time).getHours() === 12 && new Date(j.departure_date_time).getMinutes() === 30) ||
                    j.route_name === 'Sohag - Luxor' ||
                    j.route_name === 'Luxor - Aswan'
            )
            .map((j) => j.journey_id);

        const impossibleRes = await planRoutes({
            stations,
            journeys,
            originInput: 'Cairo',
            destinationInput: 'Aswan',
            excludeJourneyIds: excludedIds,
        });
        console.log(`  Only 11:45 (before arrival) & 12:10 (10m < 15m min transfer) remain -> found=${impossibleRes.found}`);
        console.log(`  Message: ${impossibleRes.recommendations.fastest.explanation}`);

        await pool.end();
        process.exit(0);
    } catch (err) {
        console.error('Demo failed:', err);
        process.exit(1);
    }
})();
