import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

// backend/.env is found by its own location, so the server and the scripts in
// backend/scripts read the same settings whichever directory they start from.
dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'), quiet: true });

const pool = mysql.createPool({
    host:               process.env.DB_HOST     || process.env.MYSQL_HOST,
    port:               Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
    user:               process.env.DB_USER     || process.env.MYSQL_USER,
    password:           process.env.DB_PASSWORD || process.env.MYSQL_PASS,
    database:           process.env.DB_NAME     || process.env.MYSQL_DATABASE,
    waitForConnections: true,
    connectionLimit:    10,
    queueLimit:         0,
    charset:            'utf8mb4',
    // DATE columns (birth_date) stay 'YYYY-MM-DD' strings: as JS Dates they
    // become local midnight and shift a day when serialised to UTC JSON.
    dateStrings:        ['DATE'],
    // MySQL 8 (caching_sha2_password) needs its RSA public key on the first login after
    // it starts; mysql2 3.26 no longer fetches it over plain TCP unless allowed. The
    // backend reaches MySQL only on the private Docker network or localhost, so fetching
    // it is safe here; a remote database would use TLS (`ssl`) instead (DEF-32).
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
    enableKeepAlive:    true,
    keepAliveInitialDelay: 30000,
});

// Non-fatal startup check: the process stays up while the DB is still booting.
pool.getConnection()
    .then(conn => { console.log('Database connected successfully'); conn.release(); })
    .catch(err  => console.error('Database connection warning:', err.message));

// Repositories use these helpers instead of try/catch boilerplate: errors
// propagate to the controller / global error handler, never get swallowed.

/** Run a SELECT and return its rows. */
export const query = async (sql, params = []) => {
    const [rows] = await pool.query(sql, params);
    return rows;
};

/** Run a SELECT and return the first row (or undefined). */
export const queryOne = async (sql, params = []) => (await query(sql, params))[0];

/** Run an INSERT / UPDATE / DELETE and return mysql2's result header. */
export const execute = async (sql, params = []) => {
    const [result] = await pool.query(sql, params);
    return result;
};

/** Run `work(conn)` inside a transaction; commit on success, roll back on any error. */
export const transaction = async (work) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const result = await work(conn);
        await conn.commit();
        return result;
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
};

export default pool;
