// Every API response has the same shape (NFR-M04):
//   { success: boolean, message: string, data?: any }
// Errors are thrown (see httpError.js) and shaped by the global error handler.

export const ok = (res, data, message = 'OK') =>
    res.status(200).json({ success: true, message, data });

export const created = (res, data, message = 'Created') =>
    res.status(201).json({ success: true, message, data });
