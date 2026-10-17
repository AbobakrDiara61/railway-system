-- ============================================================
-- Migration 001 — Phase 2 fixes
-- Safe to run on a database created from the ORIGINAL schema.sql
-- All statements are idempotent (uses IF EXISTS / IF NOT EXISTS).
-- ============================================================

USE railway;

-- ── 1. users: add OTP + verification columns ─────────────────
SET @col = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'OTPCode'
);
SET @sql_users = IF(@col = 0,
    'ALTER TABLE users ADD COLUMN OTPCode VARCHAR(10), ADD COLUMN OTPCodeExpiryDate BIGINT UNSIGNED, ADD COLUMN is_verified BOOLEAN NOT NULL DEFAULT FALSE',
    'SELECT "users OTP columns already exist" AS info'
);
PREPARE stmt_users FROM @sql_users;
EXECUTE stmt_users;
DEALLOCATE PREPARE stmt_users;

-- ── 2. ticket: drop the global UNIQUE on passenger_national_id ─
-- Find the constraint name first (may differ by MySQL version).
-- The constraint was created as a plain UNIQUE KEY on the column.
-- DROP INDEX uses the index name; in the original schema it was auto-named.
SET @idx = (
    SELECT INDEX_NAME
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'ticket'
      AND COLUMN_NAME  = 'passenger_national_id'
      AND NON_UNIQUE   = 0
      AND INDEX_NAME  != 'uq_seat_journey'   -- keep the composite one
    LIMIT 1
);
SET @sql = IF(@idx IS NOT NULL,
    CONCAT('ALTER TABLE ticket DROP INDEX `', @idx, '`'),
    'SELECT "passenger_national_id unique index already removed or not found" AS info'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ── 3. seat: drop city and state columns ─────────────────────
SET @has_city = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'seat' AND COLUMN_NAME = 'city'
);
SET @sql_seat = IF(@has_city > 0,
    'ALTER TABLE seat DROP COLUMN city, DROP COLUMN state',
    'SELECT "seat columns already dropped" AS info'
);
PREPARE stmt_seat FROM @sql_seat;
EXECUTE stmt_seat;
DEALLOCATE PREPARE stmt_seat;

-- ── 4. station: add ENGINE + CHARSET + city index ─────────────
-- ENGINE/CHARSET cannot be added via IF NOT EXISTS; the ALTER is safe to re-run.
ALTER TABLE station
    ENGINE = InnoDB,
    DEFAULT CHARSET = utf8mb4,
    COLLATE = utf8mb4_unicode_ci;

-- Add city index if missing
SET @has_idx = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'station'
      AND INDEX_NAME = 'idx_station_city'
);
SET @sql2 = IF(@has_idx = 0,
    'ALTER TABLE station ADD INDEX idx_station_city (city)',
    'SELECT "idx_station_city already exists" AS info'
);
PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

-- ── 5. route: add ENGINE + CHARSET + FK indexes ───────────────
ALTER TABLE route
    ENGINE = InnoDB,
    DEFAULT CHARSET = utf8mb4,
    COLLATE = utf8mb4_unicode_ci,
    MODIFY COLUMN distance_km DECIMAL(10,2);

SET @has_ridx = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'route'
      AND INDEX_NAME = 'idx_route_origin'
);
SET @sql3 = IF(@has_ridx = 0,
    'ALTER TABLE route ADD INDEX idx_route_origin (origin_station_id), ADD INDEX idx_route_destination (destination_station_id)',
    'SELECT "route indexes already exist" AS info'
);
PREPARE stmt3 FROM @sql3;
EXECUTE stmt3;
DEALLOCATE PREPARE stmt3;

-- ── 6. journey_instance: add route FK index if missing ────────
SET @has_jidx = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'journey_instance'
      AND INDEX_NAME = 'idx_journey_route'
);
SET @sql4 = IF(@has_jidx = 0,
    'ALTER TABLE journey_instance ADD INDEX idx_journey_route (route_id)',
    'SELECT "idx_journey_route already exists" AS info'
);
PREPARE stmt4 FROM @sql4;
EXECUTE stmt4;
DEALLOCATE PREPARE stmt4;

-- ── Done ──────────────────────────────────────────────────────
SELECT 'Migration 001 completed successfully' AS result;
