// Unit tests: global error handler (middlewares/errorHandler.js) — NFR-S07, NFR-M04.
// [EP] equivalence partitioning of error kinds.
import test from 'node:test';
import assert from 'node:assert/strict';

import { errorHandler, notFoundHandler } from '../src/middlewares/errorHandler.js';
import { badRequest, conflict, orNotFound } from '../src/utils/httpError.js';

const fakeRes = () => {
    const res = { statusCode: 0, body: null };
    res.status = (s) => { res.statusCode = s; return res; };
    res.json = (b) => { res.body = b; return res; };
    return res;
};
const handle = (err) => {
    const res = fakeRes();
    const logged = console.error;
    console.error = () => {};
    try { errorHandler(err, { method: 'GET', path: '/x' }, res, () => {}); } finally { console.error = logged; }
    return res;
};

test('UT-ERR-01 [EP] client errors keep their status and message', () => {
    const res = handle(badRequest('Seat is taken'));
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.body, { success: false, message: 'Seat is taken' });
    assert.equal(handle(conflict('dup')).statusCode, 409);
});

test('UT-ERR-02 [EP] known MySQL errors become clear 4xx responses without SQL text', () => {
    const err = Object.assign(new Error("Duplicate entry '1-5-1' for key 'ticket.uq'"), { code: 'ER_DUP_ENTRY' });
    const res = handle(err);
    assert.equal(res.statusCode, 409);
    assert.doesNotMatch(res.body.message, /Duplicate entry|ticket\.uq/);
    assert.equal(handle(Object.assign(new Error('x'), { code: 'ER_ROW_IS_REFERENCED_2' })).statusCode, 409);
});

test('UT-ERR-03 [EP] unexpected errors return a generic 500 with no stack trace (NFR-S07)', () => {
    const res = handle(new Error('ECONNREFUSED 10.0.0.5:3306 at Pool.query'));
    assert.equal(res.statusCode, 500);
    assert.deepEqual(res.body, { success: false, message: 'Internal server error' });
});

test('UT-ERR-04 [EP] unknown routes and empty lookups give 404', () => {
    const res = fakeRes();
    notFoundHandler({}, res);
    assert.equal(res.statusCode, 404);
    assert.equal(res.body.success, false);
    for (const empty of [null, undefined, []]) assert.throws(() => orNotFound(empty, 'none'), (e) => e.statusCode === 404);
    assert.deepEqual(orNotFound([1], 'none'), [1]);
});
