import { execute } from '../config/db.js';

const FIVE_MINUTES = 5 * 60_000;

/**
 * A journey whose arrival time has passed is over: `scheduled` (or `active`)
 * becomes `completed`. Cancelled journeys stay cancelled. Its delay is not
 * known, so `actual_arrival_date_time` stays empty and the delay history
 * (aiDelay.service.js, ai-service) leaves it out.
 */
export async function completeArrivedJourneys(run = execute) {
    const result = await run(
        `UPDATE journey_instance
            SET status = 'completed'
          WHERE status IN ('scheduled', 'active')
            AND arrival_date_time < NOW()`
    );
    return result.affectedRows ?? 0;
}

/** Runs completeArrivedJourneys now and then every `intervalMs`; errors are logged, never thrown. */
export function startJourneyLifecycle({ intervalMs = FIVE_MINUTES, run = execute, log = console } = {}) {
    const tick = () =>
        completeArrivedJourneys(run)
            .then((n) => n > 0 && log.log(`Marked ${n} arrived journey(s) as completed`))
            .catch((err) => log.error('Journey completion job failed:', err.message));
    tick();
    const timer = setInterval(tick, intervalMs);
    timer.unref();
    return () => clearInterval(timer);
}
