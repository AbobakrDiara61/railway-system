import test, { after } from 'node:test';
import assert from 'node:assert/strict';

import pool from '../src/config/db.js';
import { describeError, httpError } from '../src/utils/errors.js';
import { buildJourneyChanges } from '../src/queries/journey.repository.js';

// The journey repository opens the pool on import; close it so the process can exit
after(async () => {
    await pool.end();
});

// A failed database write must reach the client as a reason, not as a bare 500
test('database refusals are described for the client', () => {
    assert.deepEqual(describeError({ errno: 1451 }), {
        status: 409, code: 'STILL_REFERENCED', message: 'This record is still used by other records and cannot be deleted',
    });
    assert.equal(describeError({ errno: 1452 }).status, 400);
    assert.equal(describeError({ errno: 1452 }).code, 'RELATED_RECORD_NOT_FOUND');
    assert.equal(describeError({ code: 'ER_DUP_ENTRY' }).status, 409);
    assert.equal(describeError({ code: 'ER_DUP_ENTRY' }).code, 'DUPLICATE');
    // An error the code raised on purpose keeps its own status and message
    const notFound = describeError(httpError(404, 'Journey not found'));
    assert.equal(notFound.status, 404);
    assert.equal(notFound.message, 'Journey not found');
    // Anything else is an unexpected failure: no internal detail leaves
    const unexpected = describeError(new Error('secret stack detail'));
    assert.equal(unexpected.status, 500);
    assert.equal(unexpected.message, 'Internal server error');
});

test('a journey update changes only the fields that were sent', () => {
    const statusOnly = buildJourneyChanges({ status: 'cancelled', departure_date_time: undefined, arrival_date_time: undefined });
    assert.deepEqual(statusOnly.set, ['status = ?']);
    assert.deepEqual(statusOnly.params, ['cancelled']);

    const everything = buildJourneyChanges({ departure_date_time: 'a', arrival_date_time: 'b', status: 'completed' });
    assert.deepEqual(everything.set, ['departure_date_time = ?', 'arrival_date_time = ?', 'status = ?']);
    assert.deepEqual(everything.params, ['a', 'b', 'completed']);

    assert.deepEqual(buildJourneyChanges({}), { set: [], params: [] });
    // A column name never comes from the caller
    assert.deepEqual(buildJourneyChanges({ 'status = NULL --': 'x' }), { set: [], params: [] });
});
