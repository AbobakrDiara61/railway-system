/**
 * Removes the demo accounts with their bookings and tickets. Development only.
 *
 *   node scripts/removeDemoData.js           (or: npm run seed:demo:reset to remove and recreate)
 *
 * Only records that belong to accounts in the reserved domain
 * @demo.railegypt.test are removed. Stations, trains, routes and journeys are
 * left alone: seedRouteNetwork.js keeps them consistent on its own, and tickets
 * of real passengers may depend on them.
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

import pool from '../src/config/db.js';

const DEMO_PATTERN = '%@demo.railegypt.test';

(async () => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const [[before]] = await conn.query('SELECT COUNT(*) AS cnt FROM users WHERE email LIKE ?', [DEMO_PATTERN]);
        if (Number(before.cnt) === 0) {
            await conn.rollback();
            console.log('No demo accounts found. Nothing was removed.');
            process.exit(0);
        }

        const [tickets] = await conn.query(
            `DELETE tk FROM ticket tk
             JOIN booking b ON b.booking_id = tk.booking_id
             JOIN users u ON u.user_id = b.user_id
             WHERE u.email LIKE ?`,
            [DEMO_PATTERN]
        );
        const [bookings] = await conn.query(
            `DELETE b FROM booking b
             JOIN users u ON u.user_id = b.user_id
             WHERE u.email LIKE ?`,
            [DEMO_PATTERN]
        );
        const [users] = await conn.query('DELETE FROM users WHERE email LIKE ?', [DEMO_PATTERN]);
        await conn.commit();

        console.log(
            `Removed demo data: ${Number(users.affectedRows)} accounts, ` +
            `${Number(bookings.affectedRows)} bookings, ${Number(tickets.affectedRows)} tickets. ` +
            'Stations, trains, routes and journeys were not touched.'
        );
        process.exit(0);
    } catch (err) {
        await conn.rollback();
        console.error('Removing demo data failed:', err);
        process.exit(1);
    } finally {
        conn.release();
    }
})();
