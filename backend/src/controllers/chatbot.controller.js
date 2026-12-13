import { chat, MAX_MESSAGE_LENGTH } from '../services/chatbot/chatbot.service.js';
import { ok } from '../utils/http.js';
import { badRequest, unauthorized } from '../utils/httpError.js';

/** Factory so the handler can be tested without the assistant behind it. */
export function createChatbotController({ handle = chat, maxMessageLength = MAX_MESSAGE_LENGTH } = {}) {
    // POST /api/chat { message } — the user comes from the verified session (protect).
    const chatHandler = async (req, res) => {
        if (!req.user) throw unauthorized('Sign in to use the journey assistant');
        const { message } = req.body ?? {};
        if (typeof message !== 'string' || message.trim() === '')
            throw badRequest('Send a non-empty "message" string');
        if (message.length > maxMessageLength)
            throw badRequest(`A message may have at most ${maxMessageLength} characters`);

        const result = await handle({ userId: req.user.user_id, role: req.user.role, message: message.trim() });
        // "engine" says what answered: rules, not a language model.
        return ok(res, { engine: 'rules', ...result }, 'OK');
    };
    return { chatHandler };
}

export const { chatHandler } = createChatbotController();
