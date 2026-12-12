/**
 * Intent parsing for the assistant.
 *
 * Rule-based: keyword tables and regular expressions, no language model. The
 * parser only decides which allowlisted tool to run and with which arguments.
 * It never builds queries or commands from what the user typed.
 */

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// Extra ways of writing a station's city, keyed by the city in the station table.
export const CITY_ALIASES = {
    cairo: [],
    alexandria: ['alex', 'sidi gaber'],
    giza: [],
    tanta: [],
    mansoura: ['mansourah'],
    'beni suef': ['benisuef', 'bani suef'],
    minya: ['menya'],
    asyut: ['assiut', 'asuit'],
    sohag: [],
    luxor: [],
    aswan: [],
};

const PRIORITIES = [
    { name: 'fastest', pattern: /\b(fastest|quickest|shortest|fast(er)?|soonest|earliest)\b/ },
    { name: 'cheapest', pattern: /\b(cheapest|cheap(er)?|lowest (fare|price|cost)|least expensive|budget|affordable)\b/ },
    { name: 'safest', pattern: /\b(safest|safe(r|st)?|least delai?n?ed?|most reliable|reliable|on time|on-time|fewest transfers)\b/ },
];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalise = (value) =>
    String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_/]+/g, ' ').replace(/\s+/g, ' ').trim();

const pad2 = (n) => String(n).padStart(2, '0');
const toDateKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/**
 * Match stations in a message.
 * @param {Array<{station_id, station_name, city}>} stations
 * @returns {(text: string) => Array<{station: object, index: number, length: number}>}
 *          matches in order of appearance, longest name wins at a position
 */
export function createStationMatcher(stations) {
    const patterns = [];
    for (const station of stations) {
        const city = normalise(station.city);
        const names = new Set([city, normalise(station.station_name), ...(CITY_ALIASES[city] ?? []).map(normalise)]);
        for (const name of names) {
            if (!name) continue;
            const source = `\\b${name.split(' ').map(escapeRegExp).join('[\\s-]+')}\\b`;
            patterns.push({ station, expression: new RegExp(source, 'g'), length: name.length });
        }
    }
    // Longest first, so "cairo station" is one match and not two stations
    patterns.sort((a, b) => b.length - a.length);

    return (text) => {
        const found = [];
        for (const { station, expression } of patterns) {
            expression.lastIndex = 0;
            let match;
            while ((match = expression.exec(text)) !== null) {
                const index = match.index;
                const overlaps = found.some((f) => index < f.index + f.length && f.index < index + match[0].length);
                if (!overlaps) found.push({ station, index, length: match[0].length });
            }
        }
        return found.sort((a, b) => a.index - b.index);
    };
}

const isValidDate = (y, m, d) => {
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
};

/** "tomorrow", "2026-12-14", "on friday", "next week" … as YYYY-MM-DD, or null. */
export function parseDate(text, now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let date = null;

    const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    const iso2 = text.match(/\b(\d{1,2})[\/.](\d{1,2})\b/); // day/month, this year or next
    const weekday = text.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (iso) {
        date = isValidDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    } else if (iso2) {
        let candidate = new Date(today.getFullYear(), Number(iso2[2]) - 1, Number(iso2[1]));
        if (isValidDate(candidate.getFullYear(), Number(iso2[2]), Number(iso2[1])) && candidate < today) {
            candidate = new Date(today.getFullYear() + 1, Number(iso2[2]) - 1, Number(iso2[1]));
        }
        date = candidate;
    } else if (/\b(tomorrow|tmrw)\b/.test(text)) {
        date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    } else if (/\b(next week|in a week)\b/.test(text)) {
        date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
    } else if (/\b(today|tonight|this (morning|afternoon|evening))\b/.test(text)) {
        date = today;
    } else if (weekday) {
        const daysAhead = (WEEKDAYS.indexOf(weekday[1]) - today.getDay() + 7) % 7;
        date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysAhead);
    }
    return date ? toDateKey(date) : null;
}

export function parsePriority(text) {
    return PRIORITIES.find((p) => p.pattern.test(text))?.name ?? null;
}

/** A booking number the user typed: "booking 12", "ref #12", "12". */
export function parseBookingId(text, { bareNumber = false } = {}) {
    const labelled = text.match(/\b(?:booking|reference|ref|reservation)\s*(?:number|no\.?|id)?\s*#?\s*(\d{1,10})\b/);
    if (labelled) return Number(labelled[1]);
    const hashed = text.match(/#\s*(\d{1,10})\b/);
    if (hashed) return Number(hashed[1]);
    const bare = text.match(/^\s*(\d{1,10})\s*$/);
    if (bare && bareNumber) return Number(bare[1]);
    return null;
}

/** "at 8", "8 am", "hour 17" as an hour of day, or null. */
export function parseHour(text) {
    const match = text.match(/\b(?:at|hour|around|about)\s+(\d{1,2})(?::00)?\s*(am|pm)?\b/) ?? text.match(/\b(\d{1,2})\s*(am|pm)\b/);
    if (!match) return null;
    let hour = Number(match[1]);
    if (match[2] === 'pm' && hour < 12) hour += 12;
    if (match[2] === 'am' && hour === 12) hour = 0;
    return hour >= 0 && hour <= 23 ? hour : null;
}

const has = (text, source) => source.test(text);

/**
 * Decide what the user wants.
 *
 * Intents map one to one onto allowlisted tools. Anything with two stations
 * that fits no more specific intent is a route search.
 */
export function classifyIntent(text, { from, to, bookingId }) {
    const twoStations = Boolean(from && to);

    if (/^\s*(yes|confirm|ok(?:ay)?|sure|go ahead|do it)\b/.test(text)) return 'confirm';
    if (bookingId && !/\b(list|all|show|history)\b/.test(text)) return 'booking_status';
    if (
        has(text, /\b(delay(s|ed|ing)?|late|on time|on-time|expected|cancelled|canceled)\b/) &&
        has(text, /\b(my|me|i|i'm|i am|will)\b/) &&
        has(text, /\b(train|trip|booking|ticket|journey|seat|ride)\b/)
    )
        return 'my_trips_delay';
    if (
        has(text, /\b(bookings?|tickets?|reservations?|trips?)\b/) &&
        has(text, /\b(my|history|upcoming|past|cancel(l)?ed|i have|i've|show|list|see|view|check|do i)\b/)
    )
        return 'my_bookings';
    if (!twoStations && has(text, /\b(help|how (do|does|to|can)|what can you|guide|getting started|usage)\b/)) return 'help';
    // A greeting on its own
    if (!from && !to && /^\s*(hi|hello|hey|salam|good (morning|afternoon|evening))\b/.test(text) && text.split(/\s+/).length <= 4)
        return 'help';
    if (!from && !to && has(text, /\b(stations?)\b/) && has(text, /\b(list|which|what|where|available|all|serve)\b/)) return 'stations';
    if (has(text, /\b(how many|statistics|stats|overview|system status|dashboard|summary|totals?)\b/)) return 'system_overview';
    if (
        !twoStations &&
        has(text, /\b(direct|non-?stop)\b/) &&
        has(text, /\b(transfer|multi-?segment|multi-?leg|connection|layover|indirect|vs\.?|versus|difference|between|mean)\b/)
    )
        return 'direct_vs_transfer';
    if (has(text, /\b(schedule|timetable|departures?|departs?|leaves?|arriv(al|e|es)|next train|trains?|what time|when)\b/)) return 'schedule';
    if (has(text, /\b(delay(s|ed|ing)?|late|on time|on-time|expected|predict|heatmap|rush)\b/)) return 'delay';
    if (has(text, /\b(why|recommend|explain|difference|compare|alternative|better|best|choose|vs\.?|versus)\b/)) return 'explain_route';
    return 'find_routes';
}

/**
 * Parse one message.
 * `context` is what the user asked before, used to fill in what is left out.
 */
export function parseMessage(message, { matchStation, knownPlaces = [], now = new Date(), context = {} }) {
    const raw = String(message ?? '').trim();
    const text = normalise(raw);
    const stations = knownPlaces.map(normalise);

    const matches = matchStation(text);
    // "from X" / "to X" say which end a station is; otherwise order of mention does
    const wordsBefore = (m, count) => text.slice(Math.max(0, m.index - count), m.index);
    const afterFrom = matches.filter((m) => /(^|\s)from\s+$/.test(wordsBefore(m, 6)));
    const afterTo = matches.filter((m) => /(^|\s)(to|towards?|until)\s+$/.test(wordsBefore(m, 9)));
    let from = afterFrom[0]?.station ?? null;
    let to = afterTo[0]?.station ?? null;
    const rest = matches.filter((m) => m.station !== from && m.station !== to);
    if (!from && rest.length) from = rest.shift().station;
    if (!to && rest.length) to = rest.shift().station;

    const date = parseDate(text, now);
    const priority = parsePriority(text);
    const bookingId = parseBookingId(raw, { bareNumber: Boolean(context.bookingIds?.length) });

    // A place named after "to" or "from" that is not a station
    const namedAfter = (preposition) => {
        const found = text.match(new RegExp(`\\b${preposition}\\s+((?:[a-z]+[\\s-]+){0,1}[a-z]+)`));
        // "from Mars to Aswan": the place is "Mars", not "Mars to"
        return found ? found[1].trim().replace(/\s+(to|from)$/, '') : null;
    };
    const unknownAfter = (preposition, resolved) => {
        const place = namedAfter(preposition);
        return !resolved && place && !stations.includes(place) ? place : null;
    };
    const unknownStation = unknownAfter('to', to || afterTo.length) ?? unknownAfter('from', from || afterFrom.length);

    const contextFrom = context.route?.from ?? null;
    const contextTo = context.route?.to ?? null;
    const route = { from, to };

    if (matches.length === 1) {
        // One station: it replaces that end of the previous search
        if (from && !to) route.to = contextTo;
        if (to && !from) route.from = contextFrom;
    }
    if (matches.length === 0) {
        route.from = contextFrom;
        route.to = contextTo;
    }
    // The date carries over to a follow-up; a new route drops the old priority
    route.date = date ?? context.route?.date ?? null;
    route.priority = priority ?? (matches.length === 0 ? context.route?.priority ?? null : null);

    const intent = classifyIntent(text, { from, to, bookingId });

    return {
        raw,
        text,
        intent,
        route,
        mentioned: { from, to },
        unknownStation,
        date,
        priority,
        bookingId,
        hour: parseHour(text),
    };
}
