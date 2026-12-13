import api, { unwrap } from './axios';

// POST /api/chat — signed-in users only. The body carries the message alone:
// the server takes the user from the session cookie.
export const sendChatMessage = (message) => api.post('/chat', { message }).then(unwrap);
