// Global error handling. Express 5 forwards errors thrown in async handlers
// here, so controllers don't need try/catch. Clients never see SQL errors or
// stack traces (NFR-S07); known DB errors become clear 4xx responses.

const DB_ERRORS = {
    ER_DUP_ENTRY:                       [409, 'A record with these details already exists'],
    ER_ROW_IS_REFERENCED_2:             [409, 'This record is in use and cannot be deleted'],
    ER_NO_REFERENCED_ROW_2:             [400, 'A referenced record does not exist'],
    ER_CHECK_CONSTRAINT_VIOLATED:       [400, 'The data violates a validation rule'],
    ER_TRUNCATED_WRONG_VALUE:           [400, 'One of the values has an invalid format'],
    ER_TRUNCATED_WRONG_VALUE_FOR_FIELD: [400, 'One of the values has an invalid format'],
    ER_DATA_TOO_LONG:                   [400, 'One of the values is too long'],
};

export const notFoundHandler = (req, res) =>
    res.status(404).json({ success: false, message: 'Route not found' });

// eslint-disable-next-line no-unused-vars -- Express needs the 4-argument signature
export const errorHandler = (err, req, res, next) => {
    const status = err.statusCode ?? err.status;
    if (status && status < 500)
        return res.status(status).json({ success: false, message: err.message });

    const known = DB_ERRORS[err.code];
    if (known)
        return res.status(known[0]).json({ success: false, message: known[1] });

    console.error(`${req.method} ${req.path} failed:`, err.stack ?? err.message); // no SQL parameters or query strings in logs
    return res.status(500).json({ success: false, message: 'Internal server error' });
};
