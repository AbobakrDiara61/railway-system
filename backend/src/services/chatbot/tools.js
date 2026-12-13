import { ADMIN_ROLES } from '../../config/constants.js';

/**
 * The assistant's tools: an allowlist, and the only way a chat message reaches
 * application data. Every tool is read-only and receives already-typed
 * arguments. Nothing here takes SQL or free text from the message.
 *
 * Every tool is called as `run(args, ctx)` with
 *   ctx = { userId, role, now, data, stationList }
 * and returns { reply, data?, links?, suggestions? }.
 */

const ALL = 'all';
const ADMIN = 'admin';

export { ADMIN_ROLES };

// ── formatting ─────────────────────────────────────────────────────────────

const pad2 = (n) => String(n).padStart(2, '0');

export const formatDuration = (minutes) => {
    const m = Math.round(minutes);
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h === 0 ? `${r} min` : r === 0 ? `${h}h` : `${h}h ${r}m`;
};

const formatTime = (value) => new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const formatDay = (value) =>
    new Date(value).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const money = (value) => `EGP ${Number(value).toFixed(2).replace(/\.00$/, '')}`;
const capitalise = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const severity = (minutes) => (minutes >= 30 ? 'high' : minutes >= 18 ? 'medium' : 'low');
const isUpcoming = (row, now) => row.booking_status !== 'cancelled' && new Date(row.departure_date_time) > now;

const pathOf = (rec) =>
    rec.segments.map((s, i) => (i === 0 ? [s.from_city, s.to_city] : [s.to_city])).flat().join(' → ');

const PRIORITIES = ['fastest', 'cheapest', 'safest'];

/** The preset options of a planner result, as plain data for the client. */
const routeOptions = (result) =>
    PRIORITIES.map((priority) => {
        const rec = result.recommendations[priority];
        if (!rec?.found) return { priority, found: false };
        return {
            priority,
            found: true,
            path: pathOf(rec),
            durationMinutes: rec.totals.total_time_minutes,
            price: rec.totals.total_price,
            expectedDelayMinutes: rec.totals.expected_delay_minutes,
            transfers: rec.totals.transfers,
            explanation: rec.explanation,
            segments: rec.segments.map((s) => ({
                from: s.from_city,
                to: s.to_city,
                departure: s.departure,
                arrival: s.arrival,
                train: s.train_number,
                waitBeforeMinutes: s.wait_before_minutes,
                expectedDelayMinutes: s.expected_delay,
            })),
        };
    }).filter((o) => o.found);

const sourceNote = (source) =>
    source === 'model' ? 'Delays: AI model estimates.' : 'Delays: historical averages (the AI model is offline).';

const plannerLink = (result, priority) =>
    `/smart-route?from=${result.origin.station_id}&to=${result.destination.station_id}` +
    `${result.date ? `&date=${result.date}` : ''}${priority ? `&priority=${priority}` : ''}`;

const plannerLinks = (result, priority = null) => [
    { label: 'Open in Route Planner', to: plannerLink(result) },
    ...(priority ? [{ label: `Show the ${priority} option`, to: plannerLink(result, priority) }] : []),
];

const chosenFirst = (options, priority) =>
    priority
        ? [...options].sort((a, b) => (a.priority === priority ? -1 : b.priority === priority ? 1 : 0))
        : options;

const oneLine = (o) =>
    `• ${capitalise(o.priority)} — ${o.path}: ${formatDuration(o.durationMinutes)}, ${money(o.price)}, ` +
    `${o.transfers === 0 ? 'direct' : `${o.transfers} transfer${o.transfers > 1 ? 's' : ''}`}, ` +
    `about ${o.expectedDelayMinutes} min expected delay`;

const publicBooking = (b) => ({
    bookingId: b.booking_id,
    from: b.origin,
    to: b.destination,
    departure: b.departure_date_time,
    arrival: b.arrival_date_time,
    train: b.train_number,
    seats: b.seats,
    totalAmount: Number(b.total_amount),
    bookingStatus: b.booking_status,
    journeyStatus: b.journey_status,
    expectedDelayMinutes: b.expected_delay_minutes ?? null,
});

// ── tools ──────────────────────────────────────────────────────────────────

const find_routes = {
    name: 'find_routes',
    description: 'Route alternatives between two stations on a date',
    roles: ALL,
    run({ result, route, priority }) {
        const options = routeOptions(result);
        if (options.length === 0) {
            return {
                reply:
                    `No route from ${result.origin.city} to ${result.destination.city}` +
                    `${route.date ? ` on ${formatDay(route.date)}` : ''} fits the limits ` +
                    '(a transfer needs 15 to 240 minutes and there can be at most 2). Try another date.',
                data: { from: result.origin.city, to: result.destination.city, date: route.date, options: [] },
                links: plannerLinks(result),
            };
        }
        const ordered = chosenFirst(options, priority);
        const lines = ordered.map(oneLine);
        if (priority) lines.push(`Why it is chosen: ${ordered[0].explanation}`);
        return {
            reply:
                `Routes from ${result.origin.city} to ${result.destination.city}` +
                `${route.date ? ` on ${formatDay(route.date)}` : ''}:\n${lines.join('\n')}\n${sourceNote(result.delaySource)}`,
            data: {
                from: result.origin.city,
                to: result.destination.city,
                date: route.date,
                delaySource: result.delaySource,
                options,
            },
            links: plannerLinks(result, priority),
            suggestions: priority ? [] : ['What is the cheapest option?', 'What is the safest option?'],
        };
    },
};

const explain_route = {
    name: 'explain_route',
    description: 'Why each route alternative is ranked the way it is',
    roles: ALL,
    run(args) {
        const { result, route, priority } = args;
        const options = routeOptions(result);
        if (options.length === 0) return find_routes.run(args);
        // "Selected for fastest: 9h 10m, …" -> "Fastest: 9h 10m, …"
        const line = (o) => `• ${capitalise(o.priority)}: ${o.explanation.replace(/^Selected for \w+:\s*/, '')}`;
        return {
            reply:
                `${options.length === 1 ? 'Only one route fits' : `${options.length} routes fit`} ` +
                `${result.origin.city} to ${result.destination.city}` +
                `${route.date ? ` on ${formatDay(route.date)}` : ''}. Each priority scores every route by ` +
                'time, price, expected delay and transfers with its own weights:\n' +
                chosenFirst(options, priority).map(line).join('\n'),
            data: { from: result.origin.city, to: result.destination.city, date: route.date, options },
            links: plannerLinks(result, priority),
        };
    },
};

/** Direct trains for a route, with status and expected delay. `focus` changes the opening words. */
const departureList = async (route, ctx, focus = 'schedule') => {
    const rows = await ctx.data.departures({
        fromId: route.from?.station_id ?? null,
        toId: route.to?.station_id ?? null,
        date: route.date,
        limit: 5,
        now: ctx.now,
    });
    if (rows.length === 0) {
        return {
            reply:
                `No direct train ${route.from ? `from ${route.from.city}` : ''} ` +
                `${route.to ? `to ${route.to.city}` : ''} ${route.date ? `on ${formatDay(route.date)}` : 'in the coming days'}. ` +
                'A connection may still exist: ask for a route.',
            data: { departures: [] },
        };
    }
    const { delaysByJourneyId, delaySource } = await ctx.data.expectedDelays(rows);
    const lines = rows.map((row) => {
        const day = route.date ? '' : `${formatDay(row.departure_date_time)} `;
        const times = `${day}${formatTime(row.departure_date_time)}–${formatTime(row.arrival_date_time)}`;
        if (row.status !== 'scheduled') return `• ${times} ${row.train_number} — ${row.status.toUpperCase()}`;
        // A trip that has left keeps the status 'scheduled' in the timetable
        if (row.has_departed) return `• ${times} ${row.train_number} (${row.train_type}) — DEPARTED`;
        const delay = Number(delaysByJourneyId.get(row.journey_id) ?? 0);
        return (
            `• ${times} ${row.train_number} (${row.train_type}) — ` +
            `${delay} min expected delay (${severity(delay)}), ${row.available_seats} seats free`
        );
    });
    const ends = `${route.from ? `from ${route.from.city}` : ''}${route.to ? ` to ${route.to.city}` : ''}`;
    const head = (
        focus === 'delay'
            ? `Delay outlook ${ends} ${route.date ? `on ${formatDay(route.date)}` : 'for the next departures'}:`
            : route.date
            ? `Direct trains ${ends} on ${formatDay(route.date)}:`
            : `Next direct trains ${ends}:`
    ).replace(/\s+/g, ' ');
    return {
        reply: `${head}\n${lines.join('\n')}\n${sourceNote(delaySource)}`,
        data: {
            departures: rows.map((row) => ({
                journeyId: row.journey_id,
                train: row.train_number,
                departure: row.departure_date_time,
                arrival: row.arrival_date_time,
                status: row.status,
                departed: Boolean(row.has_departed),
                expectedDelayMinutes:
                    row.status === 'scheduled' ? Number(delaysByJourneyId.get(row.journey_id) ?? 0) : null,
                availableSeats: Number(row.available_seats),
            })),
            delaySource,
        },
    };
};

const next_departures = {
    name: 'next_departures',
    description: 'Direct trains between two stations, with status and expected delay',
    roles: ALL,
    run: ({ route }, ctx) => departureList(route, ctx),
};

const delay_outlook = {
    name: 'delay_outlook',
    description: 'Which routes are most delayed at an hour of day',
    roles: ALL,
    async run({ route, hour }, ctx) {
        if (route.from || route.to) return departureList(route, ctx, 'delay');
        const usedHour = hour ?? ctx.now.getHours();
        const heatmap = await ctx.data.heatmap({ hour: usedHour });
        const worst = [...heatmap.routes]
            .sort((a, b) => b.expected_delay_minutes - a.expected_delay_minutes)
            .slice(0, 4);
        return {
            reply:
                `Most delayed routes around ${pad2(usedHour)}:00: ` +
                worst.map((r) => `${r.route_name} about ${r.expected_delay_minutes} min (${r.severity})`).join('; ') +
                `. ${sourceNote(heatmap.delaySource)} The Delay heatmap on the Route Planner page shows all of them by hour.`,
            data: {
                hour: usedHour,
                routes: worst.map((r) => ({
                    name: r.route_name,
                    expectedDelayMinutes: r.expected_delay_minutes,
                    severity: r.severity,
                })),
            },
        };
    },
};

const bookingLine = (b) =>
    `#${b.booking_id} ${b.origin} to ${b.destination}, ${formatDay(b.departure_date_time)} ` +
    `${formatTime(b.departure_date_time)}, train ${b.train_number}` +
    `${b.seats ? `, seat${Number(b.valid_tickets) > 1 ? 's' : ''} ${b.seats}` : ''} — ${money(b.total_amount)} — ` +
    `${b.booking_status === 'cancelled' ? 'cancelled' : `booked (payment ${b.payment_status})`}`;

const my_bookings = {
    name: 'my_bookings',
    description: "The signed-in passenger's own bookings",
    roles: ALL,
    async run(args, ctx) {
        // ctx.userId comes from the verified session; a message can never name another user
        const { rows } = await ctx.data.myBookings(ctx.userId);
        if (rows.length === 0) {
            return {
                reply: 'You have no bookings yet. Open a journey page from the search results to choose a seat and book.',
                data: { bookings: [] },
            };
        }
        const notices = rows
            .filter((b) => isUpcoming(b, ctx.now))
            .map((b) =>
                b.journey_status === 'cancelled'
                    ? `• #${b.booking_id}: that journey is CANCELLED`
                    : b.expected_delay_minutes >= 18
                    ? `• #${b.booking_id}: about ${b.expected_delay_minutes} min expected delay`
                    : null)
            .filter(Boolean);
        return {
            reply:
                `Your bookings, newest first:\n${rows.map((b) => `• ${bookingLine(b)}`).join('\n')}` +
                (notices.length ? `\nBefore you travel:\n${notices.join('\n')}` : ''),
            data: { bookings: rows.map(publicBooking) },
            suggestions: ['Will my train be delayed?', `Status of booking #${rows[0].booking_id}`],
        };
    },
};

const booking_status = {
    name: 'booking_status',
    description: 'One of the signed-in passenger bookings, by number',
    roles: ALL,
    async run({ bookingId }, ctx) {
        const { rows } = await ctx.data.myBookings(ctx.userId);
        // "Not found" also covers a booking that belongs to someone else
        const booking = rows.find((b) => b.booking_id === bookingId);
        if (!booking) {
            return {
                reply: `I cannot find booking #${bookingId} among your bookings.`,
                data: { booking: null },
            };
        }
        const cancelled = booking.journey_status === 'cancelled';
        return {
            reply:
                `Booking ${bookingLine(booking)}` +
                (cancelled ? '\nThat journey is CANCELLED.' : '') +
                (!cancelled && isUpcoming(booking, ctx.now)
                    ? `\nExpected delay about ${booking.expected_delay_minutes} min.`
                    : ''),
            data: { booking: publicBooking(booking) },
        };
    },
};

const my_trips_delay = {
    name: 'my_trips_delay',
    description: 'Expected delay or cancellation for the passenger upcoming trips',
    roles: ALL,
    async run(args, ctx) {
        const { rows: all, delaySource } = await ctx.data.myBookings(ctx.userId);
        const rows = all.filter((b) => isUpcoming(b, ctx.now));
        if (rows.length === 0) {
            return { reply: 'You have no upcoming trips, so there is nothing to warn about.', data: { trips: [] } };
        }
        const when = (b) => `${formatDay(b.departure_date_time)} ${formatTime(b.departure_date_time)}`;
        const lines = rows.map((b) =>
            b.journey_status === 'cancelled'
                ? `• #${b.booking_id} on ${when(b)}: journey CANCELLED`
                : `• #${b.booking_id} on ${when(b)}: about ${b.expected_delay_minutes} min expected delay (${severity(b.expected_delay_minutes)})`
        );
        return {
            reply: `Your upcoming trips:\n${lines.join('\n')}\n${sourceNote(delaySource)}`,
            data: { trips: rows.map(publicBooking) },
        };
    },
};

const system_overview = {
    name: 'system_overview',
    description: 'Fleet, journey, booking and user counts (administrators only)',
    roles: ADMIN,
    async run(args, ctx) {
        const o = await ctx.data.overview();
        const count = (rows) => rows.map((r) => `${r.status ?? r.role} ${r.count}`).join(', ');
        return {
            reply:
                `System overview:\n• Trains: ${count(o.trains)}\n• Journeys: ${count(o.journeys)}\n` +
                `• Bookings by payment: ${o.bookings.length ? count(o.bookings) : 'none'}\n• Tickets: ${o.tickets.length ? count(o.tickets) : 'none'}\n` +
                `• Users: ${o.users.length ? count(o.users) : 'none'}`,
            data: o,
        };
    },
};

const stations = {
    name: 'stations',
    description: 'The stations the system serves',
    roles: ALL,
    run(args, ctx) {
        const byCity = [...new Set(ctx.stationList.map((s) => s.city))].sort();
        return {
            reply: `The network serves ${byCity.length} stations: ${byCity.join(', ')}.`,
            data: { stations: byCity },
        };
    },
};

const direct_vs_transfer = {
    name: 'direct_vs_transfer',
    description: 'What a direct journey and a multi-segment journey are',
    roles: ALL,
    async run({ route }, ctx) {
        const base =
            'A direct journey is one train from origin to destination: you keep your seat and nothing can go wrong ' +
            'with a connection. A multi-segment journey changes trains at an intermediate station: it can be faster or ' +
            'cheaper than the direct train, and the planner only allows a connection with a wait of 15 to 240 minutes ' +
            '(at most 2 transfers). Seats are booked per journey, so a multi-segment route is shown for planning and ' +
            'each leg is booked on its own journey page.';
        if (!route.from || !route.to) return { reply: base };
        const result = await ctx.data.planRoute({ from: route.from.city, to: route.to.city, date: route.date });
        const options = routeOptions(result);
        const direct = options.find((o) => o.transfers === 0);
        const changed = options.find((o) => o.transfers > 0);
        const example = direct
            ? ` For ${result.origin.city} to ${result.destination.city}: the direct train takes ` +
              `${formatDuration(direct.durationMinutes)} at ${money(direct.price)}` +
              (changed
                  ? `; the ${changed.priority} option with ${changed.transfers} transfer${changed.transfers > 1 ? 's' : ''} ` +
                    `takes ${formatDuration(changed.durationMinutes)} at ${money(changed.price)}.`
                  : '.')
            : '';
        return { reply: base + example, links: plannerLinks(result) };
    },
};

const help = {
    name: 'help',
    description: 'How to use the assistant and the system',
    roles: ALL,
    run(args, ctx) {
        const isAdmin = ADMIN_ROLES.includes(ctx.role);
        return {
            reply:
                'I answer from the live timetable, the route planner and your own bookings. I follow rules; no language ' +
                'model is connected, so short clear questions work best. Try:\n' +
                '• "routes from Cairo to Aswan tomorrow"\n• "why is the safest route recommended?"\n' +
                '• "next trains from Cairo to Luxor"\n• "which routes are most delayed at 8?"\n' +
                '• "show my bookings" or "will my train be delayed?"\n' +
                'To book: search a journey, pick seats on the journey page, then pay (simulated). ' +
                'Trips are cancelled from My Trips. I cannot book, cancel or change anything.' +
                (isAdmin ? '\nAdministrators can also ask for a "system overview".' : ''),
            suggestions: isAdmin
                ? ['Routes from Cairo to Aswan tomorrow', 'Show my bookings', 'System overview']
                : ['Routes from Cairo to Aswan tomorrow', 'Next trains from Cairo to Luxor', 'Show my bookings'],
        };
    },
};

const unknown = {
    name: 'unknown',
    description: 'The message matched no tool',
    roles: ALL,
    run() {
        return {
            reply: 'I did not understand that. Ask me for routes, train times, delays or your bookings, or type "help".',
            suggestions: ['Routes from Cairo to Aswan tomorrow', 'Show my bookings', 'Help'],
        };
    },
};

const need_stations = {
    name: 'need_stations',
    description: 'A route question without two stations',
    roles: ALL,
    run() {
        return { reply: 'Tell me both stations, for example: "routes from Cairo to Aswan".' };
    },
};

export const TOOLS = {
    find_routes,
    explain_route,
    next_departures,
    delay_outlook,
    my_bookings,
    booking_status,
    my_trips_delay,
    system_overview,
    stations,
    direct_vs_transfer,
    help,
    unknown,
    need_stations,
};
