/**
 * Configuration constants and weight presets for the Smart Route Planner.
 * Centralizes transfer constraints, trace bounds, AI microservice timeouts,
 * and priority weightings so there are no magic numbers in the routing engine.
 */

export const MIN_TRANSFER_MINUTES = 15;
export const MAX_WAIT_MINUTES = 240; // 4 hours max layover between legs
export const MAX_TRANSFERS = 2;
export const MAX_TRACE_STEPS = 300;

export const DEFAULT_PRIORITY = 'fastest';
export const VALID_PRIORITIES = ['fastest', 'cheapest', 'safest'];

/**
 * Cost coefficients:
 *   edgeCost = time * minutes + price * egp + delay * expectedDelayMin + transfer * isTransfer
 *
 * - fastest: minimizes total travel + wait time, lightly penalizes delays/transfers
 * - cheapest: minimizes total fare (EGP), uses small time weight to break ties
 * - safest: heavily penalizes expected delay and train transfers
 */
export const PRIORITY_WEIGHTS = {
    fastest:  { time: 1.0,  price: 0.0, delay: 0.2, transfer: 15 },
    cheapest: { time: 0.05, price: 1.0, delay: 0.0, transfer: 5 },
    safest:   { time: 0.25, price: 0.0, delay: 2.5, transfer: 35 },
};

export const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
export const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS) || 1500;
export const DELAY_CACHE_TTL_MS = Number(process.env.DELAY_CACHE_TTL_MS) || 60_000;

export const EGYPT_HOLIDAY_MONTH_DAYS = new Set([
    '01-07', '01-25', '03-20', '04-25', '05-01', '07-23',
]);
