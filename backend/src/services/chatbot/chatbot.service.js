import { CITY_ALIASES, createStationMatcher, parseMessage } from './nlu.js';
import { TOOLS, ADMIN_ROLES } from './tools.js';
import { chatbotData } from '../../queries/chatbot.repository.js';

/**
 * The assistant: parses a message, picks one allowlisted tool and runs it.
 * Rule-based by design; no language model and no tool outside `tools.js`.
 */

export const MAX_MESSAGE_LENGTH = 500;
const SESSION_TTL_MS = 30 * 60_000; // what the user asked before is remembered this long
const STATIONS_TTL_MS = 5 * 60_000; // and the station list is refreshed this often

// Two intents are named after the question, not after the tool that answers it
const TOOL_OF_INTENT = { schedule: 'next_departures', delay: 'delay_outlook' };
const needsBothStations = new Set(['find_routes', 'explain_route']);
const needsAStation = new Set(['next_departures']);

/**
 * @param {object}   data         read functions (see queries/chatbot.repository.js)
 * @param {object}   tools        allowlisted tools; the tests add a fake write tool here
 * @param {Function} now          clock
 * @param {number}   sessionTtlMs how long a user's context is kept
 */
export function createChatbotService({
    data = chatbotData,
    tools = TOOLS,
    now = () => new Date(),
    sessionTtlMs = SESSION_TTL_MS,
} = {}) {
    const sessions = new Map();
    let stationCache = null;
    let stationList = [];
    let knownPlaces = [];

    // Stations change rarely, but an administrator can add one, so the list is re-read now and then
    const matcherOf = async () => {
        if (!stationCache || stationCache.expiresAt <= now().getTime()) {
            try {
                stationList = await data.stations();
                knownPlaces = [
                    ...stationList.flatMap((s) => [s.city, s.station_name]),
                    ...stationList.flatMap((s) => CITY_ALIASES[s.city.toLowerCase()] ?? []),
                ].filter(Boolean);
                stationCache = { matcher: createStationMatcher(stationList), expiresAt: now().getTime() + STATIONS_TTL_MS };
            } catch (error) {
                stationCache = null; // try again on the next message
                throw error;
            }
        }
        return stationCache.matcher;
    };

    const respond = (intent, toolName, extra) => ({ intent, tool: toolName, ...extra });

    async function runTool(toolName, args, ctx, session) {
        const tool = tools[toolName] ?? TOOLS.unknown;

        if (tool.roles === 'admin' && !ADMIN_ROLES.includes(ctx.role)) {
            return respond(toolName, toolName, {
                denied: true,
                reply:
                    'System-wide figures are for administrators. I can still help with routes, ' +
                    'train times, delays and your own bookings.',
            });
        }

        // Nothing the assistant can do today changes data. A tool that does must
        // be confirmed in the very next message before it runs.
        if (tool.writes && ctx.confirmed !== toolName) {
            session.pending = { toolName, args };
            return respond(toolName, toolName, {
                requiresConfirmation: true,
                reply: 'That would change data. Reply "confirm" to go ahead, or ask something else.',
            });
        }

        return respond(toolName, toolName, await tool.run(args, ctx));
    }

    async function handle({ userId, role, message }) {
        const at = now();
        for (const [key, session] of sessions) {
            if (session.expiresAt <= at.getTime()) sessions.delete(key);
        }
        const session = sessions.get(userId) ?? { context: {}, pending: null };
        session.expiresAt = at.getTime() + sessionTtlMs;
        sessions.set(userId, session);

        const parsed = parseMessage(message, {
            matchStation: await matcherOf(),
            knownPlaces,
            now: at,
            context: session.context,
        });
        const { route, intent } = parsed;
        const toolName = TOOL_OF_INTENT[intent] ?? intent;
        const ctx = { userId, role, now: at, data, stationList };

        try {
            // A confirmation only counts when it directly follows the question
            const pending = session.pending;
            session.pending = null;

            if (intent === 'confirm') {
                if (!pending) {
                    return respond(intent, 'confirm', {
                        reply: 'There is nothing to confirm. I cannot book, cancel or change trips from the chat.',
                    });
                }
                return runTool(pending.toolName, pending.args, { ...ctx, confirmed: pending.toolName }, session);
            }

            if (parsed.unknownStation && needsBothStations.has(toolName)) {
                return respond(intent, 'unknown_station', {
                    reply:
                        `I do not know a station called "${parsed.unknownStation}". The network serves ` +
                        `${stationList.map((s) => s.city).join(', ')}.`,
                });
            }
            if (needsBothStations.has(toolName) && !(route.from && route.to)) {
                const given = route.from?.city ?? route.to?.city;
                return respond(intent, 'need_stations', {
                    reply: given
                        ? `You mentioned ${given}. Which station is the other end? For example: "routes from ${given} to Aswan".`
                        : 'Tell me both stations, for example: "routes from Cairo to Aswan".',
                });
            }
            if (needsAStation.has(toolName) && !route.from && !route.to) {
                return respond(intent, 'need_stations', {
                    reply: 'Which station do you mean? For example: "next trains from Cairo" or "trains from Cairo to Luxor".',
                });
            }

            switch (toolName) {
                case 'booking_status':
                    return runTool(toolName, { bookingId: parsed.bookingId }, ctx, session);

                case 'my_bookings':
                case 'my_trips_delay': {
                    const result = await runTool(toolName, {}, ctx, session);
                    // Booking numbers can then be given on their own: "12"
                    const listed = result.data?.bookings ?? result.data?.trips ?? [];
                    session.context.bookingIds = listed.map((b) => b.bookingId);
                    return result;
                }

                case 'stations':
                case 'help':
                case 'system_overview':
                    return runTool(toolName, {}, ctx, session);

                case 'next_departures': {
                    // "trains from Cairo" asks about that station, not about the previous route
                    const one = parsed.mentioned.from && !parsed.mentioned.to ? 'from' : !parsed.mentioned.from && parsed.mentioned.to ? 'to' : null;
                    const asked = one ? { [one]: route[one], date: route.date } : route;
                    return runTool(toolName, { route: asked, hour: parsed.hour }, ctx, session);
                }
                case 'delay_outlook':
                    return runTool(toolName, { route, hour: parsed.hour }, ctx, session);

                case 'direct_vs_transfer':
                    // With both stations the explanation gets a real example
                    return runTool(toolName, { route, data }, ctx, session);

                default: {
                    // find_routes and explain_route
                    const result = await data.planRoute({ from: route.from.city, to: route.to.city, date: route.date });
                    session.context.route = {
                        from: { city: result.origin.city, station_id: result.origin.station_id },
                        to: { city: result.destination.city, station_id: result.destination.station_id },
                        date: result.date,
                        priority: parsed.priority,
                    };
                    return runTool(toolName, { result, route, priority: parsed.priority }, ctx, session);
                }
            }
        } catch (error) {
            // The planner rejects a bad date or an unknown station with a 400 that says why
            if (error.statusCode === 400) return respond(intent, toolName, { reply: error.message });
            console.error('Error in chatbot tool', intent, error);
            return respond(intent, toolName, {
                reply: 'I could not answer that right now. Try again, or use the search and Route Planner pages.',
            });
        }
    }

    return { handle, sessions };
}

const defaultService = createChatbotService();
export const chat = (args) => defaultService.handle(args);
