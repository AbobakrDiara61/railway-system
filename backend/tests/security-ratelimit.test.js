// Security tests for rate limiting (NFR-S08, OWASP A07 / A04). They use up the
// auth budget of 20 requests per hour, so run them last and restart the backend
// afterwards. Needs the front end too: the limit must hold behind the nginx
// proxy even when the client forges X-Forwarded-For.
//
//   API_BASE_URL=http://localhost:5000/api FRONTEND_URL=http://localhost:5173 npm run test:security
import { test } from 'node:test';
import assert from 'node:assert/strict';

const FRONTEND = process.env.FRONTEND_URL;
const skip = FRONTEND ? false : 'Set FRONTEND_URL (the nginx proxy in front of the API)';

const attempt = (headers = {}) => fetch(`${FRONTEND}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ email: 'passenger@rail.eg', password: 'WrongPassword1!' }),
});

test('ST-23 [A07] Password guessing is stopped after 20 attempts an hour, and a forged X-Forwarded-For does not reset the count', { skip }, async () => {
    const statuses = [];
    for (let i = 0; i < 25; i += 1)
        statuses.push((await attempt({ 'X-Forwarded-For': `203.0.113.${i}` })).status); // a new "client IP" every time
    const firstBlocked = statuses.indexOf(429);
    assert.ok(firstBlocked > 0 && firstBlocked <= 20, `blocked after ${firstBlocked} attempts: ${statuses.join(',')}`);
    assert.ok(statuses.slice(firstBlocked).every((s) => s === 429), 'stays blocked');
    const blocked = await attempt();
    assert.equal(blocked.status, 429);
    assert.match((await blocked.json()).message, /Too many attempts/);
    assert.ok(blocked.headers.get('ratelimit-reset') || blocked.headers.get('retry-after'), 'tells the client when to retry');
});
