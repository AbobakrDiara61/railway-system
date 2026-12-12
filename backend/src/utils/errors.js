/**
 * Errors the controllers turn into a specific HTTP response.
 * Anything thrown without `statusCode` is treated as an unexpected 500.
 */
export const httpError = (statusCode, message, code) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    if (code) err.code = code;
    return err;
};

// Migration 005 moved the "one valid ticket per seat and journey" rule onto
// uq_active_seat_journey. The old name is still recognised so the message is
// right on a database that has not run the migration yet.
const SEAT_KEY_INDEXES = ['uq_active_seat_journey', 'uq_seat_journey'];

/** True when a failed INSERT was refused because the seat is already sold. */
export const isSeatTakenError = (error) => {
    if (error?.code !== 'ER_DUP_ENTRY') return false;
    const message = String(error.sqlMessage || '');
    return SEAT_KEY_INDEXES.some((name) => message.includes(name));
};

export const seatTakenError = (seatNumbers) =>
    httpError(409, `Seat(s) ${seatNumbers.join(', ')} already reserved for this journey`, 'SEAT_ALREADY_BOOKED');

/** errno 1451: a foreign key with ON DELETE RESTRICT refused the delete. */
export const isReferencedRowError = (error) => error?.errno === 1451 || error?.code === 'ER_ROW_IS_REFERENCED_2';

/** errno 1452: the insert names a record that does not exist (bad foreign key). */
export const isMissingReferenceError = (error) =>
    error?.errno === 1452 || error?.code === 'ER_NO_REFERENCED_ROW_2';

/** errno 1062: a unique key was hit. */
export const isDuplicateError = (error) => error?.code === 'ER_DUP_ENTRY';

/** Status, code and message for an error, with the database refusals worded for the client. */
export const describeError = (error, fallback = 'Internal server error') => {
    if (error?.statusCode && error.statusCode < 500)
        return { status: error.statusCode, code: error.code, message: error.message };
    if (isReferencedRowError(error))
        return { status: 409, code: 'STILL_REFERENCED', message: 'This record is still used by other records and cannot be deleted' };
    if (isMissingReferenceError(error))
        return { status: 400, code: 'RELATED_RECORD_NOT_FOUND', message: 'A related record does not exist' };
    if (isDuplicateError(error))
        return { status: 409, code: 'DUPLICATE', message: 'A record with the same unique value already exists' };
    return { status: 500, code: undefined, message: fallback };
};

/** Send an error for a CRUD handler: readable reasons for refusals, a generic 500 otherwise. */
export const respondError = (res, error, fallback) => {
    const { status, code, message } = describeError(error, fallback);
    if (status >= 500) console.error('Unhandled error:', error);
    return res.status(status).json({ success: false, ...(code ? { code } : {}), message });
};
