/**
 * An error that maps straight to an HTTP response. Throw it anywhere in a
 * request (controller, repository, service): the global error handler sends
 * `{ success: false, message }` with this status.
 */
export class HttpError extends Error {
    constructor(statusCode, message) {
        super(message);
        this.statusCode = statusCode;
    }
}

export const badRequest   = (message) => new HttpError(400, message);
export const unauthorized = (message) => new HttpError(401, message);
export const forbidden    = (message) => new HttpError(403, message);
export const notFound     = (message) => new HttpError(404, message);
export const conflict     = (message) => new HttpError(409, message);

/** Throw `notFound(message)` when a lookup/update/delete found nothing. */
export const orNotFound = (value, message) => {
    if (!value || (Array.isArray(value) && value.length === 0)) throw notFound(message);
    return value;
};

/**
 * `.catch()` helper for deletes: a foreign-key "row is referenced" error becomes
 * a 409 with a message saying what still uses the record.
 */
export const whenInUse = (message) => (error) => {
    throw error.code === 'ER_ROW_IS_REFERENCED_2' ? conflict(message) : error;
};
