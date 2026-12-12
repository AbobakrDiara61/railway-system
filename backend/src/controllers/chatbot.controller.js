import { chat, MAX_MESSAGE_LENGTH } from '../services/chatbot/chatbot.service.js';

/**
 * Factory so the handler can be tested without the assistant.
 */
export function createChatbotController({
    handle = chat,
    maxMessageLength = MAX_MESSAGE_LENGTH,
} = {}) {
    // POST /api/chat  { message }
    // The user comes from the verified session (protect); the body only carries the message.
    const chatHandler = async (req, res) => {
        try {
            if (!req.user)
                return res.status(401).json({ success: false, message: "Unauthorized: No Token Provided" });

            const { message } = req.body ?? {};
            if (typeof message !== 'string' || message.trim() === '')
                return res.status(400).json({
                    success: false,
                    code: 'INVALID_MESSAGE',
                    message: 'Send a non-empty "message" string',
                });
            if (message.length > maxMessageLength)
                return res.status(400).json({
                    success: false,
                    code: 'MESSAGE_TOO_LONG',
                    message: `A message may have at most ${maxMessageLength} characters`,
                });

            const result = await handle({
                userId: req.user.user_id,
                role: req.user.role,
                message: message.trim(),
            });
            // "engine" says what answered: rules, not a language model
            return res.status(200).json({ success: true, engine: 'rules', ...result });
        } catch (err) {
            console.error('Error in chatHandler', err);
            return res.status(500).json({ success: false, message: 'The assistant could not answer' });
        }
    };

    return { chatHandler };
}

const { chatHandler: defaultHandler } = createChatbotController();
export const chatHandler = defaultHandler;
