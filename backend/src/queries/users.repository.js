import { query, queryOne, execute, transaction } from "../config/db.js";

export const retrieveAllUsers = () =>
    query(`SELECT * FROM users ORDER BY created_at DESC`);

export const retrieveUser = (userId) =>
    queryOne(`SELECT * FROM users WHERE user_id = ?`, [userId]);

export const retrieveUserByEmail = (email) =>
    queryOne(`SELECT * FROM users WHERE email = ?`, [email]);

// Booking report (GET /api/users/report).
export const retrieveBookingReport = async () => ({
    totalBookings: (await queryOne(`SELECT COUNT(*) AS count FROM booking`)).count,
    perPaymentMethod: await query(`
        SELECT payment_method, COUNT(*) AS count FROM booking GROUP BY payment_method`),
    perPaymentStatus: await query(`
        SELECT payment_status, COUNT(*) AS count FROM booking GROUP BY payment_status`),
    perUser: await query(`
        SELECT u.user_id, u.full_name, COUNT(*) AS count
        FROM booking b JOIN users u ON u.user_id = b.user_id
        GROUP BY u.user_id, u.full_name
        ORDER BY count DESC`),
});

// Registration: the caller sets role / verification, never the client.
export const createUser = async (user) =>
    (await execute(`
        INSERT INTO users
            (first_name, last_name, email, password_hash, phone, birth_date, national_id,
             passport_number, city, street, building, role, OTPCode, OTPCodeExpiryDate, is_verified)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.first_name, user.last_name, user.email, user.password_hash, user.phone,
         user.birth_date, user.national_id, user.passport_number ?? null,
         user.city ?? null, user.street ?? null, user.building ?? null,
         user.role, user.OTPCode ?? null, user.OTPCodeExpiryDate ?? null, user.is_verified ? 1 : 0],
    )).insertId;

export const updateUsersPassword = async ({ user_id, password_hash }) =>
    (await execute(`UPDATE users SET password_hash = ? WHERE user_id = ?`, [password_hash, user_id])).affectedRows;

export const PROFILE_FIELDS = [
    'first_name', 'last_name', 'phone', 'city', 'street', 'building', 'birth_date', 'national_id',
];

// FR-05: only the fields present in `changes` are written; '' clears an optional field.
export const updateUserProfile = async (user_id, changes) => {
    const fields = PROFILE_FIELDS.filter(f => changes[f] !== undefined);
    if (fields.length === 0) return 0;
    return (await execute(
        `UPDATE users SET ${fields.map(f => `${f} = ?`).join(', ')} WHERE user_id = ?`,
        [...fields.map(f => (changes[f] === '' ? null : changes[f])), user_id],
    )).affectedRows;
};

export const setOTP = async ({ user_id, OTPCode, OTPCodeExpiryDate }) =>
    (await execute(
        `UPDATE users SET OTPCode = ?, OTPCodeExpiryDate = ? WHERE user_id = ?`,
        [OTPCode, OTPCodeExpiryDate, user_id],
    )).affectedRows;

export const setResetCode = async ({ user_id, ResetCode, ResetCodeExpiryDate }) =>
    (await execute(
        `UPDATE users SET ResetCode = ?, ResetCodeExpiryDate = ? WHERE user_id = ?`,
        [ResetCode, ResetCodeExpiryDate, user_id],
    )).affectedRows;

export const markVerified = async (user_id) =>
    (await execute(
        `UPDATE users SET is_verified = TRUE, OTPCode = NULL, OTPCodeExpiryDate = NULL WHERE user_id = ?`,
        [user_id],
    )).affectedRows;

// Bookings (and their tickets, via ON DELETE CASCADE) go with the user:
// booking.user_id is RESTRICT, and FR-05 / FR-18 require permanent deletion.
export const deleteUserWithBookings = (userId) => transaction(async (conn) => {
    await conn.query(`DELETE FROM booking WHERE user_id = ?`, [userId]);
    const [result] = await conn.query(`DELETE FROM users WHERE user_id = ?`, [userId]);
    return result.affectedRows;
});
