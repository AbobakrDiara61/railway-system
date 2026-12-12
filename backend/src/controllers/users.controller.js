import {
    retrieveAllUsers,
    retrieveUser,
    retrieveBookingReport,
    deleteUserWithBookings,
} from '../queries/users.repository.js';
import { ROLES } from '../config/constants.js';
import { toPublicUser } from '../utils/auth.js';
import { ok } from '../utils/http.js';
import { badRequest, forbidden, orNotFound } from '../utils/httpError.js';

export const getAllUsers = async (req, res) => ok(res, (await retrieveAllUsers()).map(toPublicUser));
export const getReport   = async (req, res) => ok(res, await retrieveBookingReport());

export const getUserById = async (req, res) =>
    ok(res, toPublicUser(orNotFound(await retrieveUser(req.params.id), 'User not found')));

// DELETE /api/users/:id — FR-18. Admins remove accounts (and their bookings),
// but nobody deletes themselves here and only a Super Admin removes another admin.
export const deleteUserById = async (req, res) => {
    const target = orNotFound(await retrieveUser(req.params.id), 'User not found');
    if (target.user_id === req.user.user_id)
        throw badRequest('Use Profile → Delete account to remove your own account');
    if (target.role !== ROLES.PASSENGER && req.user.role !== ROLES.SUPER_ADMIN)
        throw forbidden('Only a Super Admin can delete admin accounts');

    await deleteUserWithBookings(target.user_id);
    return ok(res, null, 'User deleted successfully');
};
