// Unit tests: server-side pricing (config/pricing.js, services/bookingRules.quoteBooking)
// FR-09, NFR-S05, Appendix B. [EP] equivalence partitioning, [BVA] boundary value analysis.
import test from 'node:test';
import assert from 'node:assert/strict';

import { pricePerSeat, totalBookingPrice, RATES, MIN_SEAT_PRICE } from '../src/config/pricing.js';
import { quoteBooking } from '../src/services/bookingRules.js';

// Distance at which the economy price reaches the minimum fare exactly (20 km with the defaults).
const floorKm = MIN_SEAT_PRICE / RATES.economy;

test('UT-PRC-01 [BVA] minimum fare: just below, at and just above the floor distance', () => {
    assert.equal(pricePerSeat(floorKm - 0.02, 'economy'), MIN_SEAT_PRICE, 'below the floor pays the minimum');
    assert.equal(pricePerSeat(floorKm, 'economy'), MIN_SEAT_PRICE, 'at the floor');
    assert.equal(pricePerSeat(floorKm + 0.02, 'economy'), Number(((floorKm + 0.02) * RATES.economy).toFixed(2)));
    assert.ok(pricePerSeat(floorKm + 0.02, 'economy') > MIN_SEAT_PRICE);
});

test('UT-PRC-02 [BVA] zero, missing and invalid distance cost the minimum fare (never 0 or NaN)', () => {
    for (const km of [0, undefined, null, NaN]) assert.equal(pricePerSeat(km, 'economy'), MIN_SEAT_PRICE);
});

test('UT-PRC-03 [EP] seat class partitions: economy, business, first, and unknown/missing → economy', () => {
    const km = 208;
    assert.equal(pricePerSeat(km, 'economy'), km * RATES.economy);
    assert.equal(pricePerSeat(km, 'business'), km * RATES.business);
    assert.equal(pricePerSeat(km, 'first'), km * RATES.first);
    assert.equal(pricePerSeat(km, 'FIRST'), km * RATES.first, 'class is case-insensitive');
    assert.equal(pricePerSeat(km, 'royal'), km * RATES.economy);
    assert.equal(pricePerSeat(km, undefined), km * RATES.economy);
});

test('UT-PRC-04 [EP] prices are rounded to 2 decimal places (piastres)', () => {
    const p = pricePerSeat(123.457, 'economy');
    assert.equal(p, Number(p.toFixed(2)));
    assert.equal(totalBookingPrice(33.33, 'economy', 3), Number((pricePerSeat(33.33, 'economy') * 3).toFixed(2)));
});

test('UT-PRC-05 [EP] booking quote: Cairo → Alexandria (208 km), 2 seats = 104.00 per seat, 208.00 total', () => {
    assert.deepEqual(quoteBooking(208, 2), { price_per_seat: 208 * RATES.economy, total_amount: 2 * 208 * RATES.economy });
    assert.deepEqual(quoteBooking('208.00', 1), quoteBooking(208, 1), 'DECIMAL strings from MySQL are handled');
});

test('UT-PRC-06 [BVA] booking quote at the seat-count limits: 1 seat and 10 seats', () => {
    const one = quoteBooking(100, 1);
    assert.equal(one.total_amount, one.price_per_seat);
    assert.equal(quoteBooking(100, 10).total_amount, Number((one.price_per_seat * 10).toFixed(2)));
});
