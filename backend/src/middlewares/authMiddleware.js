import jwt from 'jsonwebtoken';
import { retrieveUser } from '../queries/users.repository.js';
import { AUTH_COOKIE } from '../utils/auth.js';
import { unauthorized } from '../utils/httpError.js';

// Reads the JWT from the auth cookie (or a Bearer header for API clients)
// and attaches the current user row to req.user.
export const protect = async (req, res, next) => {
    const token = req.cookies?.[AUTH_COOKIE] ?? req.headers.authorization?.replace(/^Bearer /, '');
    if (!token) throw unauthorized('Unauthorized: no token provided');

    let decoded;
    try {
        decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    } catch (err) {
        throw unauthorized(err.name === 'TokenExpiredError' ? 'Unauthorized: token expired' : 'Unauthorized: invalid token');
    }

    const user = await retrieveUser(decoded.user_id);
    if (!user) throw unauthorized('Unauthorized: invalid token');

    req.user = user;
    next();
};
