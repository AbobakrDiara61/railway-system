/**
 * Seed script: creates a super_admin user if none exists.
 * Reads credentials from environment variables — never hardcoded.
 *
 * Usage:
 *   node scripts/seedSuperAdmin.js
 *
 * Required env vars (add to backend/.env):
 *   SUPER_ADMIN_EMAIL
 *   SUPER_ADMIN_PASSWORD
 *   SUPER_ADMIN_FIRST_NAME  (optional, default 'Super')
 *   SUPER_ADMIN_LAST_NAME   (optional, default 'Admin')
 */

import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pool from '../src/config/db.js';

const {
    SUPER_ADMIN_EMAIL,
    SUPER_ADMIN_PASSWORD,
    SUPER_ADMIN_FIRST_NAME = 'Super',
    SUPER_ADMIN_LAST_NAME  = 'Admin',
} = process.env;

if (!SUPER_ADMIN_EMAIL || !SUPER_ADMIN_PASSWORD) {
    console.error('ERROR: SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set in .env');
    process.exit(1);
}

(async () => {
    try {
        // Check if a super_admin already exists
        const [existing] = await pool.query(
            'SELECT user_id FROM users WHERE role = ? LIMIT 1',
            ['super_admin']
        );

        if (existing.length > 0) {
            console.log(`Super admin already exists (user_id=${existing[0].user_id}). Nothing to do.`);
            process.exit(0);
        }

        // Check if the email is already taken
        const [byEmail] = await pool.query(
            'SELECT user_id FROM users WHERE email = ? LIMIT 1',
            [SUPER_ADMIN_EMAIL]
        );
        if (byEmail.length > 0) {
            console.error(`ERROR: Email ${SUPER_ADMIN_EMAIL} is already in use by another user.`);
            process.exit(1);
        }

        const password_hash = await bcrypt.hash(SUPER_ADMIN_PASSWORD, 10);

        const [result] = await pool.query(
            `INSERT INTO users
                (first_name, last_name, email, password_hash, role, is_verified)
             VALUES (?, ?, ?, ?, 'super_admin', TRUE)`,
            [SUPER_ADMIN_FIRST_NAME, SUPER_ADMIN_LAST_NAME, SUPER_ADMIN_EMAIL, password_hash]
        );

        console.log(`✅  Super admin created: ${SUPER_ADMIN_EMAIL} (user_id=${result.insertId})`);
        process.exit(0);
    } catch (err) {
        console.error('Seed failed:', err.message);
        process.exit(1);
    }
})();
