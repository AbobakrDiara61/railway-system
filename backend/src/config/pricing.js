/**
 * Server-side pricing configuration.
 * ASSUMPTION (per project spec): Distance-based calculation; server-side only.
 *
 * Rates are per-km, per seat. Minimum price prevents rounding to 0.
 * Override via environment variables to avoid a redeploy for price changes:
 *   PRICE_ECONOMY_PER_KM, PRICE_BUSINESS_PER_KM, PRICE_FIRST_PER_KM, PRICE_MIN_SEAT
 */

const RATES = {
    economy:   Number(process.env.PRICE_ECONOMY_PER_KM)  || 0.50,   // EGP/km
    business:  Number(process.env.PRICE_BUSINESS_PER_KM) || 1.00,
    first:     Number(process.env.PRICE_FIRST_PER_KM)    || 1.50,
};

const MIN_SEAT_PRICE = Number(process.env.PRICE_MIN_SEAT) || 10.00; // EGP floor

/**
 * Calculate the price for one seat.
 * @param {number} distanceKm  - route distance in km (from route.distance_km)
 * @param {string} seatClass   - 'economy' | 'business' | 'first' (from carriage.class)
 * @returns {number}           - price rounded to 2 decimal places
 */
export const pricePerSeat = (distanceKm, seatClass) => {
    const rate = RATES[seatClass?.toLowerCase()] ?? RATES.economy;
    const raw  = (distanceKm || 0) * rate;
    return Math.max(parseFloat(raw.toFixed(2)), MIN_SEAT_PRICE);
};

/**
 * Calculate total booking amount for multiple seats.
 * @param {number}   distanceKm
 * @param {string}   seatClass
 * @param {number}   seatCount
 * @returns {number}
 */
export const totalBookingPrice = (distanceKm, seatClass, seatCount) =>
    parseFloat((pricePerSeat(distanceKm, seatClass) * seatCount).toFixed(2));

export { RATES, MIN_SEAT_PRICE };
