import {
    recommendRoutesFromDb,
    getDelayHeatmapFromDb,
} from '../services/routePlanner.service.js';
import {
    checkAiServiceStatus,
    fetchAiModelInfo,
} from '../services/aiDelay.service.js';

function createValidationError(message, code = 'VALIDATION_ERROR') {
    const err = new Error(message);
    err.statusCode = 400;
    err.code = code;
    return err;
}

/**
 * Strictly parse comma-separated positive integers (e.g. "12,15").
 * Rejects non-numeric tokens to prevent injection or silent NaN coercion.
 */
export function parsePositiveIntCsv(rawValue, fieldName) {
    if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
        return [];
    }
    const tokens = String(rawValue)
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t.length > 0);

    const parsed = [];
    for (const token of tokens) {
        if (!/^\d+$/.test(token) || Number(token) <= 0) {
            throw createValidationError(
                `${fieldName} must contain comma-separated positive integers`,
                'INVALID_FILTER_IDS'
            );
        }
        parsed.push(Number(token));
    }
    return parsed;
}

function parseCustomWeights(query) {
    const hasAny =
        query.time !== undefined ||
        query.price !== undefined ||
        query.delay !== undefined ||
        query.transfers !== undefined ||
        query.transfer !== undefined;

    if (!hasAny) return null;

    const rawTransfer = query.transfers !== undefined ? query.transfers : query.transfer;
    const rawMap = {
        time: query.time,
        price: query.price,
        delay: query.delay,
        transfer: rawTransfer,
    };

    const parsed = {};
    for (const [key, val] of Object.entries(rawMap)) {
        if (val === undefined || String(val).trim() === '') {
            parsed[key] = 0;
            continue;
        }
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) {
            throw createValidationError(
                `Weight '${key === 'transfer' ? 'transfers' : key}' must be a non-negative number`,
                'INVALID_WEIGHTS'
            );
        }
        parsed[key] = num;
    }

    if (Object.values(parsed).every((v) => v === 0)) {
        throw createValidationError(
            'At least one custom weight must be greater than 0',
            'INVALID_WEIGHTS'
        );
    }

    return parsed;
}

/**
 * Factory allowing pure, DB-free controller integration tests.
 */
export function createRoutePlannerController({
    recommendFn = recommendRoutesFromDb,
    heatmapFn = getDelayHeatmapFromDb,
    aiStatusFn = checkAiServiceStatus,
    aiModelInfoFn = fetchAiModelInfo,
} = {}) {
    const recommendRoutesHandler = async (req, res) => {
        try {
            const { from, to, date, priority, excludeJourneyIds, excludeTrainIds } = req.query;

            if (!from || !to || String(from).trim() === '' || String(to).trim() === '') {
                return res.status(400).json({
                    success: false,
                    code: 'MISSING_PARAMS',
                    message: 'Query parameters "from" and "to" are required',
                });
            }

            const customWeights = parseCustomWeights(req.query);
            const parsedExcludeJourneys = parsePositiveIntCsv(excludeJourneyIds, 'excludeJourneyIds');
            const parsedExcludeTrains = parsePositiveIntCsv(excludeTrainIds, 'excludeTrainIds');

            const result = await recommendFn({
                originInput: String(from).trim(),
                destinationInput: String(to).trim(),
                date: date ? String(date).trim() : null,
                priority: priority ? String(priority).trim().toLowerCase() : undefined,
                customWeights,
                excludeJourneyIds: parsedExcludeJourneys,
                excludeTrainIds: parsedExcludeTrains,
            });

            return res.status(200).json({
                success: true,
                message: result.found ? 'Routes found' : 'No route found',
                ...result,
            });
        } catch (err) {
            if (err.statusCode && err.statusCode < 500) {
                return res.status(err.statusCode).json({
                    success: false,
                    code: err.code || 'VALIDATION_ERROR',
                    message: err.message,
                });
            }
            console.error('Error in recommendRoutesHandler:', err);
            return res.status(500).json({
                success: false,
                code: 'INTERNAL_ERROR',
                message: 'Failed to compute route recommendations',
            });
        }
    };

    const getDelayHeatmapHandler = async (req, res) => {
        try {
            const { hour, date, month } = req.query;
            const parsedHour = hour !== undefined && String(hour).trim() !== ''
                ? Number(hour)
                : new Date().getHours();

            const result = await heatmapFn({
                hour: parsedHour,
                date: date ? String(date).trim() : null,
                month: month !== undefined && String(month).trim() !== '' ? Number(month) : null,
            });

            return res.status(200).json({
                success: true,
                message: 'Delay heatmap generated',
                ...result,
            });
        } catch (err) {
            if (err.statusCode && err.statusCode < 500) {
                return res.status(err.statusCode).json({
                    success: false,
                    code: err.code || 'VALIDATION_ERROR',
                    message: err.message,
                });
            }
            console.error('Error in getDelayHeatmapHandler:', err);
            return res.status(500).json({
                success: false,
                code: 'INTERNAL_ERROR',
                message: 'Failed to generate delay heatmap',
            });
        }
    };

    // Never fails with 5xx when Python is down; always returns 200 with fallback metadata.
    const getAiStatusHandler = async (_req, res) => {
        try {
            const status = await aiStatusFn();
            return res.status(200).json({
                success: true,
                message: status.available ? 'AI service available' : 'AI service unavailable, using historical averages',
                ...status,
                fallback: status.fallback || 'historical_average',
            });
        } catch (err) {
            return res.status(200).json({
                success: true,
                message: 'AI service unavailable, using historical averages',
                available: false,
                mode: 'historical_average',
                fallback: 'historical_average',
                reason: err?.message || 'AI service unreachable',
            });
        }
    };

    const getAiModelInfoHandler = async (_req, res) => {
        try {
            const info = await aiModelInfoFn();
            return res.status(200).json({
                success: true,
                message: 'Model info retrieved',
                ...info,
            });
        } catch (err) {
            return res.status(200).json({
                success: true,
                message: 'AI service unavailable, using historical averages',
                available: false,
                fallback: 'historical_average',
                modelInfo: null,
                reason: err?.message || 'AI service unreachable',
            });
        }
    };

    return {
        recommendRoutesHandler,
        getDelayHeatmapHandler,
        getAiStatusHandler,
        getAiModelInfoHandler,
    };
}

const defaultController = createRoutePlannerController();

export const recommendRoutesHandler = defaultController.recommendRoutesHandler;
export const getDelayHeatmapHandler = defaultController.getDelayHeatmapHandler;
export const getAiStatusHandler = defaultController.getAiStatusHandler;
export const getAiModelInfoHandler = defaultController.getAiModelInfoHandler;
