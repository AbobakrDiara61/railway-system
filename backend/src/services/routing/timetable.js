/**
 * The timetable the routing engines search.
 *
 * Every Rail Egypt journey runs one route from its origin station straight to
 * its destination, so a journey is one "connection": board at the origin at
 * the departure time, leave the train at the destination at the arrival time.
 */
import { pricePerSeat } from '../../config/pricing.js';

const pad2 = (n) => String(n).padStart(2, '0');

/** Local calendar day of a date, as YYYY-MM-DD. */
export function toDateKey(dateVal) {
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * One journey row with the numbers the search needs: times in milliseconds,
 * the ride length in whole minutes (at least 1), the economy fare and the
 * expected delay in minutes. The ISO time strings are made only for the
 * trips that end up in an answer: building them for every trip took half of
 * the preparation time in the benchmark.
 */
export function parseJourney(j, delaysByJourneyId) {
    const depMs = new Date(j.departure_date_time).getTime();
    const arrMs = new Date(j.arrival_date_time).getTime();
    const trip = Object.create(lazyIso);
    Object.assign(trip, j);
    trip.depMs = depMs;
    trip.arrMs = arrMs;
    trip.depDateKey = toDateKey(new Date(depMs));
    trip.rideMinutes = Math.max(1, Math.round((arrMs - depMs) / 60_000));
    trip.price = pricePerSeat(Number(j.distance_km) || 0, 'economy');
    trip.expectedDelay = Number(delaysByJourneyId?.get(j.journey_id) ?? 0);
    return trip;
}

const lazyIso = {
    get depIso() {
        return new Date(this.depMs).toISOString();
    },
    get arrIso() {
        return new Date(this.arrMs).toISOString();
    },
};

/** First index in the ascending array `arr` whose value is >= `value`. */
export function lowerBound(arr, value) {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr[mid] < value) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

/**
 * Parsed trips plus, for every station, its departures sorted by time, so the
 * departures inside a transfer window are found with one binary search.
 */
export function buildTimetable(journeys, delaysByJourneyId) {
    const trips = journeys.map((j) => parseJourney(j, delaysByJourneyId));
    trips.sort((a, b) => a.depMs - b.depMs || a.journey_id - b.journey_id);
    trips.forEach((t, i) => {
        t.index = i;
    });

    const departures = new Map(); // stationId -> { trips: [], times: [] }
    for (const t of trips) {
        let entry = departures.get(t.origin_station_id);
        if (!entry) {
            entry = { trips: [], times: [] };
            departures.set(t.origin_station_id, entry);
        }
        entry.trips.push(t);
        entry.times.push(t.depMs);
    }
    return { trips, departures };
}

/**
 * The trips a passenger arriving with `arrival` can change to: they leave the
 * same station between minTransfer and maxWait minutes later (whole minutes,
 * rounded like the wait shown to the passenger) and do not go straight back.
 */
export function* transferTargets(timetable, arrival, minTransferMinutes, maxWaitMinutes) {
    const entry = timetable.departures.get(arrival.destination_station_id);
    if (!entry) return;
    // Rounding to whole minutes can admit a departure up to 30 s early.
    let i = lowerBound(entry.times, arrival.arrMs + (minTransferMinutes - 0.5) * 60_000);
    for (; i < entry.trips.length; i++) {
        const next = entry.trips[i];
        const waitMinutes = Math.round((next.depMs - arrival.arrMs) / 60_000);
        if (waitMinutes > maxWaitMinutes) break;
        if (waitMinutes < minTransferMinutes) continue;
        if (next.destination_station_id === arrival.origin_station_id) continue;
        yield { trip: next, waitMinutes };
    }
}
