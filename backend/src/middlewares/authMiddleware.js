import jwt from 'jsonwebtoken';
import { retrieveUser } from '../queries/users.repository.js';

const protect = async (req, res, next) => {
    try {
        let token = req.cookies?.token;

        if (!token && req.headers.authorization) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (!token)
            return res.status(401).json({ success: false, message: "Unauthorized: No Token Provided" });

        // jwt.verify THROWS on a bad / expired token, so it must be handled
        // separately: that is a 401 (client problem), not a 500 (server problem).
        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
        } catch (err) {
            const message = err.name === 'TokenExpiredError'
                ? "Unauthorized: Token Expired"
                : "Unauthorized: Invalid Token";
            return res.status(401).json({ success: false, message });
        }

        const user = await retrieveUser(decoded.user_id);
        if (!user)
            return res.status(401).json({ success: false, message: "Unauthorized: Invalid Token" });

        req.user = user;
        next();
    } catch (error) {
        console.error("Error In authentication middleware", error);
        // Don't leak internal error text to the client
        return res.status(500).json({ success: false, message: "Authentication failed" });
    }
}

export {
    protect
};