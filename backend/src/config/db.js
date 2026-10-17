import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config({ quiet: true });

const pool = mysql.createPool({
    host:               process.env.MYSQL_HOST     || process.env.DB_HOST,
    user:               process.env.MYSQL_USER     || process.env.DB_USER,
    password:           process.env.MYSQL_PASS     || process.env.DB_PASSWORD,
    database:           process.env.MYSQL_DATABASE || process.env.DB_NAME,
    // Pool settings
    waitForConnections: true,
    connectionLimit:    10,
    queueLimit:         0,
    charset:            'utf8mb4',
    // Keeps idle connections alive
    enableKeepAlive:    true,
    keepAliveInitialDelay: 30000,
});

// Validate on startup (non-fatal — the process stays up even if DB is temporarily down)
pool.getConnection()
    .then(conn => { console.log('Database connected successfully'); conn.release(); })
    .catch(err  => console.error('Database connection warning:', err.message));

export default pool;

