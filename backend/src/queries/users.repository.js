import pool from "../config/db.js";

export const retrieveAllUsers = async () => {
    try {
        const [users, _] = await pool.query(`
            SELECT *
            FROM users;
        `)
        return users;
    } catch (error) {
        console.log("Error happened in retrieveUsers query");
        console.error(error);
    }
}

// GET user (client)
export const retrieveUser = async (userId) => {
    try {
        const [user, _] = await pool.query(`
            SELECT * from users WHERE user_id = ?;
        `, [userId])
        return user[0];
    } catch (error) {
        console.log("Error happened in retrieveUser query");
        console.error(error);
    }
}

export const retrieveUserByEmail = async (email) => {
    try {
        const [user, _] = await pool.query(`
            SELECT *
            FROM users
            WHERE email = ?;
        `, [email])
        return user[0];
    } catch (error) {
        console.log("Error happened in retrieveUserByEmail query");
        console.error(error);
    }
}


export const retrieveUsersBookings = async () => {
    try {
        const [users, _] = await pool.query(`
            SELECT *
            FROM users as U
            JOIN booking as B
            ON U.user_id = B.user_id
            GROUP BY U.user_id, booking_id;
        `)
        return users;
    } catch (error) {
        console.log("Error happened in retrieveUsersBookings query");
        console.error(error);
    }
} 

export const retrieveCertainUsers = async (status, method) => {
    try {
        // Fixed B-11: was two separate HAVING clauses which is invalid SQL —
        // only the last HAVING wins; combined into one HAVING with AND
        let query = `
            SELECT full_name, email, phone, passport_number, payment_status, payment_method
            FROM users as U
            JOIN booking as B
            ON U.user_id = B.user_id
            GROUP BY U.user_id, booking_id
        `;
        const queryParams = [];
        const conditions = [];

        if (status) {
            conditions.push('B.payment_status = ?');
            queryParams.push(status);
        }
        if (method) {
            conditions.push('B.payment_method = ?');
            queryParams.push(method);
        }
        if (conditions.length > 0) {
            query += ' HAVING ' + conditions.join(' AND ');
        }

        const [user] = await pool.query(query, queryParams);
        return user;
    } catch (error) {
        console.error("Error happened in retrieveCertainUsers query", error);
        throw error;
    }
}

export const retrieveBookingCounts = async () => {
    try {
        const [counts, _] = await pool.query(`
            SELECT COUNT(*) AS Number_Of_Books
            FROM users as U
            JOIN booking as B
            ON U.user_id = B.user_id;
        `)
        return counts;
    } catch (error) {
        console.log("Error happened in retrieveBookingCounts query");
        console.error(error);
    }
}

export const retrieveBookingCountsPerMethod = async () => {
    try {
        const [counts, _] = await pool.query(`
            SELECT payment_method, COUNT(*) AS Number_Of_Books
            FROM users as U
            JOIN booking as B
            ON U.user_id = B.user_id
            GROUP BY B.payment_method;
        `)
        return counts;
    } catch (error) {
        console.log("Error happened in retrieveBookingCountsPerMethod query");
        console.error(error);
    }
}

export const retrieveBookingCountsPerUser = async () => {
    try {
        const [counts, _] = await pool.query(`
            SELECT full_name, COUNT(*) AS Number_Of_Books
            FROM users as U
            JOIN booking as B
            ON U.user_id = B.user_id
            GROUP BY U.user_id;
        `)
        return counts;
    } catch (error) {
        console.log("Error happened in retrieveBookingCountsPerUser query");
        console.error(error);
    }
}

/* export const retrieveUsersBookingsHistory = async (id) => {
    try {
        const [users, _] = await pool.query(`
            SELECT full_name, B.booking_id, B.booking_date, 
            B.total_amount, B.payment_status, 
            JI.journey_id, r.route_name, s1.station_name as origin,
            s2.station_name as destination,
            departure_date_time, arrival_date_time
            
            FROM users as U
            JOIN booking as B ON U.user_id = B.user_id
            JOIN ticket as TK on B.booking_id = TK.booking_id
            JOIN journey_instance as JI ON TK.journey_id = JI.journey_id
            JOIN route as R ON R.route_id = JI.route_id
            JOIN station S1 ON R.origin_station_id = S1.station_id
            JOIN station S2 ON R.destination_station_id = S2.station_id
            WHERE U.user_id = ?
            GROUP BY U.user_id, booking_id, TK.journey_id;
        `, [ id ])
        return users;
    } catch (error) {
        console.log("Error happened in retrieveUsersBookingsHistory query");
        console.error(error);
    }
}
*/

// Creating user — called at registration; role is always set by the caller (never from client)
export const createUser = async (user) => {
    const { 
        first_name, 
        last_name, 
        email, 
        password_hash, 
        phone, 
        birth_date, 
        national_id, 
        passport_number, 
        role,
        OTPCode,
        OTPCodeExpiryDate,
        city, 
        street, 
        building,
        is_verified = 1
    } = user;
    try {
        const [newUser] = await pool.query(`
            INSERT INTO users
                (first_name, last_name, email, password_hash, phone, birth_date,
                 national_id, passport_number, role,
                 OTPCode, OTPCodeExpiryDate,
                 city, street, building, is_verified)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        `, [first_name, last_name, email, password_hash, phone, birth_date,
            national_id, passport_number, role,
            OTPCode ?? null, OTPCodeExpiryDate ?? null,
            city, street, building, is_verified ? 1 : 0]);
        return newUser.insertId;
    } catch (error) {
        console.error("Error happened in createUser query", error);
        throw error;
    }
}

// Updating user password
export const updateUsersPassword = async (user) => {
    const { 
        password_hash, 
        user_id
    } = user;
    try {
        const [updatedUser, _] = await pool.query(`
            UPDATE users
            SET password_hash = ?
            WHERE user_id = ?;
        `, [password_hash, user_id]);
        return {
            info: updatedUser.info,
            affectedRows: updatedUser.affectedRows
        };
    } catch (error) {
        console.error("Error happened in updateUsersPassword query", error);
        throw error;
    }
}

// Updating user profile (name, email, phone)
export const updateUserProfile = async ({ user_id, first_name, last_name, email, phone, city, street, building, birth_date, national_id }) => {
    try {
        const [result] = await pool.query(`
            UPDATE users
            SET first_name = COALESCE(?, first_name),
                last_name = COALESCE(?, last_name),
                email = COALESCE(?, email),
                phone = COALESCE(?, phone),
                city = COALESCE(?, city),
                street = COALESCE(?, street),
                building = COALESCE(?, building),
                birth_date = COALESCE(?, birth_date),
                national_id = COALESCE(?, national_id)
            WHERE user_id = ?;
        `, [first_name || null, last_name || null, email || null, phone || null, city || null, street || null, building || null, birth_date || null, national_id || null, user_id]);
        return result;
    } catch (error) {
        console.error("Error happened in updateUserProfile query", error);
        throw error;
    }
}

// Save OTP code + expiry for a user (used by register and generate-otp)
export const setOTP = async ({ user_id, OTPCode, OTPCodeExpiryDate }) => {
    try {
        const [result] = await pool.query(`
            UPDATE users
            SET OTPCode = ?, OTPCodeExpiryDate = ?
            WHERE user_id = ?;
        `, [OTPCode, OTPCodeExpiryDate, user_id]);
        return result.affectedRows;
    } catch (error) {
        console.error('Error in setOTP query', error);
        throw error;
    }
};

// Mark user as verified and clear the OTP (called after successful verifyOTP)
export const markVerified = async (user_id) => {
    try {
        const [result] = await pool.query(`
            UPDATE users
            SET is_verified = TRUE, OTPCode = NULL, OTPCodeExpiryDate = NULL
            WHERE user_id = ?;
        `, [user_id]);
        return result.affectedRows;
    } catch (error) {
        console.error('Error in markVerified query', error);
        throw error;
    }
};

// updateRefreshToken kept for future use; refresh tokens are deferred
export const updateRefreshToken = async (user) => {
    const { 
        refreshToken, 
        user_id
    } = user;
    try {
        const [updatedUser] = await pool.query(`
            UPDATE users
            SET refresh_token = ?
            WHERE user_id = ?;
        `, [refreshToken, user_id]);
        return {
            info: updatedUser.info,
            affectedRows: updatedUser.affectedRows
        };
    } catch (error) {
        console.error('Error happened in updateRefreshToken query', error);
    }
}


// Delete user together with their bookings (tickets cascade from booking).
// Plain deleteUser() violates the booking.user_id RESTRICT FK for any user
// who has ever booked — PDF FR-05 requires permanent account deletion.
export const deleteUserWithBookings = async (userId) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        await conn.query(`DELETE FROM booking WHERE user_id = ?`, [userId]);
        const [deletedUser] = await conn.query(`DELETE FROM users WHERE user_id = ?`, [userId]);
        await conn.commit();
        return deletedUser.affectedRows;
    } catch (error) {
        await conn.rollback();
        console.error("Error happened in deleteUserWithBookings query", error);
        throw error;
    } finally {
        conn.release();
    }
}

// Deleting user (admin only) 
export const deleteUser = async (userId) => {
    try {
        const [deletedUser, _] = await pool.query(`
            DELETE FROM users
            WHERE user_id = ?;
        `, [userId])
        return deletedUser.affectedRows;
    } catch (error) {
        console.log("Error happened in deleteUser query");
        console.error(error);
        throw error; // let controllers map FK conflicts to 409 (sweep fix)
    }
}

// Testing Self Invoked Function
/* (async () => {
    try {
        // console.log((await retrieveUsersBookingsHistory('2')));
        console.log((await retrieveUserByEmail('omaribrahim@email.com')));
    } catch (error) {
        console.log(error);
    }
})() */