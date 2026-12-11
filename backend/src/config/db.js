import mysql from 'mysql2/promise'
import dotenv from 'dotenv'

dotenv.config({ quiet: true });

const pool = mysql.createPool({
    host:               process.env.DB_HOST     || process.env.MYSQL_HOST,
    port:               Number(process.env.DB_PORT || process.env.MYSQL_PORT || 3306),
    user:               process.env.DB_USER     || process.env.MYSQL_USER,
    password:           process.env.DB_PASSWORD || process.env.MYSQL_PASS,
    database:           process.env.DB_NAME     || process.env.MYSQL_DATABASE,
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

