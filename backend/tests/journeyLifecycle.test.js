import test from 'node:test';
import assert from 'node:assert/strict';

import { completeArrivedJourneys, startJourneyLifecycle } from '../src/services/journeyLifecycle.service.js';
import pool from '../src/config/db.js';

test.after(() => pool.end().catch(() => {})); // unit tests need no database

test('UT-JRN-01 [ST] Arrived scheduled or active journeys are marked completed; cancelled ones are not touched', async () => {
    const calls = [];
    const changed = await completeArrivedJourneys(async (sql) => {
        calls.push(sql.replace(/\s+/g, ' ').trim());
        return { affectedRows: 3 };
    });
    assert.equal(changed, 3);
    assert.equal(calls.length, 1);
    assert.match(calls[0], /SET status = 'completed'/);
    assert.match(calls[0], /status IN \('scheduled', 'active'\)/);
    assert.match(calls[0], /arrival_date_time < NOW\(\)/);
    assert.doesNotMatch(calls[0], /cancelled/);
});

test('UT-JRN-02 The job logs a database failure instead of crashing the server', async () => {
    const errors = [];
    const stop = startJourneyLifecycle({
        run: async () => {
            throw new Error('connection lost');
        },
        log: { log() {}, error: (...args) => errors.push(args.join(' ')) },
    });
    await new Promise((resolve) => setImmediate(resolve));
    stop();
    assert.equal(errors.length, 1);
    assert.match(errors[0], /connection lost/);
});
