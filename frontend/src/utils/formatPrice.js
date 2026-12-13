// Display-only mirror of the server pricing (backend/src/config/pricing.js):
// EGP 0.50 per km, minimum EGP 10 per seat, economy rate for every class (C-09).
// The server recomputes the real price on every booking (NFR-S05).
const RATE_PER_KM = 0.5;
const MIN_SEAT_PRICE = 10;

export const estimateSeatPrice = (distanceKm) =>
  Math.max(MIN_SEAT_PRICE, Number(((Number(distanceKm) || 0) * RATE_PER_KM).toFixed(2)));

export function formatPrice(amount) {
  const num = Number(amount);
  if (amount === null || amount === undefined || Number.isNaN(num)) return '—';
  return `EGP ${num.toLocaleString('en-EG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
