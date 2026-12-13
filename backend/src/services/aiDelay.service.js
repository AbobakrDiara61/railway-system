import pool from '../config/db.js';
import {
    AI_SERVICE_URL,
    AI_TIMEOUT_MS,
    DELAY_CACHE_TTL_MS,
    EGYPT_HOLIDAY_MONTH_DAYS,
} from '../config/routePlanner.config.js';

const pad2 = (n) => String(n).padStart(2, '0');

function isRushHour(hour) {
    return (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19);
}

/**
 * Convert JS Date.getDay() (0=Sun..6=Sat) to Python weekday (0=Mon..6=Sun)
 * so both Node cache/features and Python scikit-learn model agree.
 */
function toPythonWeekday(dateObj) {
    return (dateObj.getDay() + 6) % 7;
}

function buildFeaturePayload(journey) {
    const dep = new Date(journey.departure_date_time);
    const hour = dep.getHours();
    const weekday = toPythonWeekday(dep); // 0=Mon .. 4=Fri .. 6=Sun
    const month = dep.getMonth() + 1;
    const md = `${pad2(month)}-${pad2(dep.getDate())}`;

    return {
        journey_id: journey.journey_id,
        route_id: journey.route_id,
        route_name: journey.route_name,
        origin_city: journey.origin_city,
        destination_city: journey.destination_city,
        distance_km: Number(journey.distance_km) || 0,
        hour,
        weekday,
        month,
        is_weekend: weekday === 4 || weekday === 5 ? 1 : 0, // Fri/Sat in Egypt
        is_holiday: EGYPT_HOLIDAY_MONTH_DAYS.has(md) ? 1 : 0,
        train_type: journey.train_type || journey.type || 'express',
    };
}

/**
 * Compute fallback expected delays via SQL GROUP BY on historical completed journeys
 * whose actual arrival was recorded (journeys completed automatically have no measured delay).
 * Groups by (route_id, rush_bucket) with a route-level average fallback.
 */
export async function fetchHistoricalDelaysFromDb(queryFn = (...args) => pool.query(...args)) {
    const [bucketRows] = await queryFn(`
        SELECT
            route_id,
            CASE
                WHEN HOUR(departure_date_time) BETWEEN 7 AND 9
                  OR HOUR(departure_date_time) BETWEEN 16 AND 19 THEN 'rush'
                ELSE 'off_peak'
            END AS rush_bucket,
            ROUND(AVG(delay_minutes), 2) AS avg_delay
        FROM journey_instance
        WHERE status = 'completed' AND actual_arrival_date_time IS NOT NULL
        GROUP BY route_id, rush_bucket
    `);

    const [routeRows] = await queryFn(`
        SELECT route_id, ROUND(AVG(delay_minutes), 2) AS avg_delay
        FROM journey_instance
        WHERE status = 'completed' AND actual_arrival_date_time IS NOT NULL
        GROUP BY route_id
    `);

    const byBucket = new Map();
    for (const row of bucketRows) {
        byBucket.set(`${row.route_id}:${row.rush_bucket}`, Number(row.avg_delay) || 0);
    }

    const byRoute = new Map();
    for (const row of routeRows) {
        byRoute.set(row.route_id, Number(row.avg_delay) || 0);
    }

    return { byBucket, byRoute };
}

/**
 * Factory creating an injectable delay provider with short timeout,
 * in-memory cache keyed by (route_id, hour, weekday), and SQL GROUP BY fallback.
 */
export function createDelayProvider({
    aiUrl = AI_SERVICE_URL,
    timeoutMs = AI_TIMEOUT_MS,
    cacheTtlMs = DELAY_CACHE_TTL_MS,
    fetchFn = globalThis.fetch,
    queryFn = (...args) => pool.query(...args),
} = {}) {
    const cache = new Map(); // key: `${route_id}:${hour}:${weekday}:${train_type}:${month}:${is_holiday}` -> { delay, source, expiresAt }

    // Month and holiday flag are features of the model, so they are part of the key:
    // without them a heatmap request for another month could reuse this month's value.
    const getCacheKey = (feat) =>
        `${feat.route_id}:${feat.hour}:${feat.weekday}:${feat.train_type}:${feat.month}:${feat.is_holiday}`;

    async function getBatchExpectedDelays(journeys) {
        const delaysByJourneyId = new Map();
        if (!Array.isArray(journeys) || journeys.length === 0) {
            return { delaysByJourneyId, delaySource: 'model', fallbackReason: null };
        }

        const now = Date.now();
        const uncachedFeatures = [];
        const cachedSources = new Set();
        let cachedFallbackReason = null;

        for (const j of journeys) {
            const feat = buildFeaturePayload(j);
            const key = getCacheKey(feat);
            const entry = cache.get(key);

            if (entry && entry.expiresAt > now) {
                delaysByJourneyId.set(j.journey_id, entry.delay);
                cachedSources.add(entry.source);
                if (entry.reason && !cachedFallbackReason) cachedFallbackReason = entry.reason;
            } else {
                uncachedFeatures.push({ journey: j, feat, key });
            }
        }

        if (uncachedFeatures.length === 0) {
            const delaySource = cachedSources.has('historical_average') && !cachedSources.has('model')
                ? 'historical_average'
                : 'model';
            return {
                delaysByJourneyId,
                delaySource,
                fallbackReason: delaySource === 'historical_average' ? cachedFallbackReason : null,
            };
        }

        // Try Python FastAPI /predict-delay/batch first
        try {
            if (typeof fetchFn !== 'function') {
                throw new Error('Fetch implementation unavailable');
            }

            const response = await fetchFn(`${aiUrl}/predict-delay/batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ items: uncachedFeatures.map((u) => u.feat) }),
                signal: AbortSignal.timeout(timeoutMs),
            });

            if (!response.ok) {
                throw new Error(`AI service responded with HTTP ${response.status}`);
            }

            const data = await response.json();
            const predictions = Array.isArray(data?.predictions) ? data.predictions : null;
            if (!predictions || predictions.length !== uncachedFeatures.length) {
                throw new Error('Invalid prediction payload from AI service');
            }

            for (let i = 0; i < uncachedFeatures.length; i++) {
                const { journey, key } = uncachedFeatures[i];
                const rawPred = Number(predictions[i]?.predicted_delay_minutes ?? predictions[i]);
                const delay = Number.isFinite(rawPred) ? Math.max(0, Number(rawPred.toFixed(1))) : 0;
                delaysByJourneyId.set(journey.journey_id, delay);
                cache.set(key, { delay, source: 'model', expiresAt: now + cacheTtlMs });
            }

            return { delaysByJourneyId, delaySource: 'model', fallbackReason: null };
        } catch (aiErr) {
            // Fallback: compute expected_delay via GROUP BY on historical completed journeys
            const fallbackReason = aiErr?.name === 'TimeoutError'
                ? `AI service timed out after ${timeoutMs}ms`
                : (aiErr?.message || 'AI service unreachable');

            const { byBucket, byRoute } = await fetchHistoricalDelaysFromDb(queryFn);
            for (const { journey, feat, key } of uncachedFeatures) {
                const bucket = isRushHour(feat.hour) ? 'rush' : 'off_peak';
                const delay = byBucket.get(`${feat.route_id}:${bucket}`)
                    ?? byRoute.get(feat.route_id)
                    ?? 0;
                const rounded = Number(Number(delay).toFixed(1));
                delaysByJourneyId.set(journey.journey_id, rounded);
                cache.set(key, {
                    delay: rounded,
                    source: 'historical_average',
                    reason: fallbackReason,
                    expiresAt: now + Math.min(cacheTtlMs, 15_000),
                });
            }

            return {
                delaysByJourneyId,
                delaySource: 'historical_average',
                fallbackReason,
            };
        }
    }

    async function checkAiServiceStatus() {
        try {
            const [healthRes, infoRes] = await Promise.all([
                fetchFn(`${aiUrl}/health`, { signal: AbortSignal.timeout(timeoutMs) }),
                fetchFn(`${aiUrl}/model-info`, { signal: AbortSignal.timeout(timeoutMs) }),
            ]);
            if (!healthRes.ok) {
                return {
                    available: false,
                    mode: 'historical_average',
                    fallback: 'historical_average',
                    reason: `HTTP ${healthRes.status}`,
                };
            }
            const health = await healthRes.json();
            const modelInfo = infoRes.ok ? await infoRes.json() : null;
            return {
                available: true,
                mode: 'model',
                fallback: 'historical_average',
                health,
                modelInfo,
            };
        } catch (err) {
            return {
                available: false,
                mode: 'historical_average',
                fallback: 'historical_average',
                reason: err?.message || 'AI service unreachable',
            };
        }
    }

    async function fetchAiModelInfo() {
        try {
            const infoRes = await fetchFn(`${aiUrl}/model-info`, {
                signal: AbortSignal.timeout(timeoutMs),
            });
            if (!infoRes.ok) {
                return {
                    available: false,
                    fallback: 'historical_average',
                    modelInfo: null,
                    reason: `HTTP ${infoRes.status}`,
                };
            }
            const modelInfo = await infoRes.json();
            return {
                available: true,
                fallback: 'historical_average',
                modelInfo,
            };
        } catch (err) {
            return {
                available: false,
                fallback: 'historical_average',
                modelInfo: null,
                reason: err?.message || 'AI service unreachable',
            };
        }
    }

    function clearCache() {
        cache.clear();
    }

    return {
        getBatchExpectedDelays,
        checkAiServiceStatus,
        fetchAiModelInfo,
        clearCache,
    };
}

const defaultProvider = createDelayProvider();

export const getBatchExpectedDelays = defaultProvider.getBatchExpectedDelays;
export const checkAiServiceStatus = defaultProvider.checkAiServiceStatus;
export const fetchAiModelInfo = defaultProvider.fetchAiModelInfo;
