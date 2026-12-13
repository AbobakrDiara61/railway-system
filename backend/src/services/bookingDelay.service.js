import { getBatchExpectedDelays } from './aiDelay.service.js';

/**
 * Adds `expected_delay_minutes` and `delay_source` to every booking row whose
 * booking is live and whose journey is still scheduled and in the future (FR-10, FR-23). Uses the AI
 * model when it answers, otherwise historical averages (C-13).
 */
export async function attachExpectedDelays(rows, now = new Date()) {
    const upcoming = rows.filter(
        (row) => row.booking_status !== 'cancelled' && row.journey_status === 'scheduled' && new Date(row.departure_date_time) > now,
    );
    if (upcoming.length === 0) return { rows, delaySource: null, fallbackReason: null };

    const { delaysByJourneyId, delaySource, fallbackReason } = await getBatchExpectedDelays(upcoming);
    for (const row of upcoming) {
        row.expected_delay_minutes = Number(delaysByJourneyId.get(row.journey_id) ?? 0);
        row.delay_source = delaySource;
    }
    return { rows, delaySource, fallbackReason };
}
