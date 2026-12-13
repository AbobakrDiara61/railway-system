import { isId } from '../utils/validate.js';
import { badRequest } from '../utils/httpError.js';

// router.param handler: refuse ids such as "1 OR 1=1" before any query runs.
// MySQL would otherwise read the string as 1 and answer for record 1.
export const idParam = (req, res, next, value, name) =>
    isId(value) ? next() : next(badRequest(`Invalid ${name}`));
