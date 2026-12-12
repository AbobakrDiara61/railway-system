import { ADMIN_ROLES, ROLES } from '../config/constants.js';
import { forbidden, unauthorized } from '../utils/httpError.js';

export const isAdmin = (user) => ADMIN_ROLES.includes(user?.role);

// NFR-S04: role checks run at route level, before any controller logic.
export const authorizeRoles = (...roles) => (req, res, next) => {
    if (!req.user) throw unauthorized('Unauthorized');
    if (!roles.includes(req.user.role))
        throw forbidden(`You are not allowed to access this. Required: ${roles.join(' or ')}`);
    next();
};

export const adminOnly      = authorizeRoles(...ADMIN_ROLES);
export const superAdminOnly = authorizeRoles(ROLES.SUPER_ADMIN);
