-- ============================================================
-- Migration 004 — Smart Route Recommendation schema additions
-- Safe & idempotent: checks INFORMATION_SCHEMA before altering.
-- Adds delay tracking to journey_instance, coordinates to station,
-- composite status+departure index, and ensures route.distance_km DECIMAL(10,2).
-- ============================================================

USE railway;

-- ── 1. journey_instance: add delay_minutes ───────────────────
SET @has_delay = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'journey_instance'
      AND COLUMN_NAME  = 'delay_minutes'
);
SET @sql_delay = IF(@has_delay = 0,
    'ALTER TABLE journey_instance ADD COLUMN delay_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0',
    'SELECT "journey_instance.delay_minutes already exists" AS info'
);
PREPARE stmt_delay FROM @sql_delay;
EXECUTE stmt_delay;
DEALLOCATE PREPARE stmt_delay;

-- ── 2. journey_instance: add actual_arrival_date_time ────────
SET @has_actual_arr = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'journey_instance'
      AND COLUMN_NAME  = 'actual_arrival_date_time'
);
SET @sql_actual_arr = IF(@has_actual_arr = 0,
    'ALTER TABLE journey_instance ADD COLUMN actual_arrival_date_time DATETIME NULL',
    'SELECT "journey_instance.actual_arrival_date_time already exists" AS info'
);
PREPARE stmt_actual_arr FROM @sql_actual_arr;
EXECUTE stmt_actual_arr;
DEALLOCATE PREPARE stmt_actual_arr;

-- ── 3. journey_instance: composite index (status, departure_date_time) ─
SET @has_jidx = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'journey_instance'
      AND INDEX_NAME   = 'idx_journey_status_departure'
);
SET @sql_jidx = IF(@has_jidx = 0,
    'ALTER TABLE journey_instance ADD INDEX idx_journey_status_departure (status, departure_date_time)',
    'SELECT "idx_journey_status_departure already exists" AS info'
);
PREPARE stmt_jidx FROM @sql_jidx;
EXECUTE stmt_jidx;
DEALLOCATE PREPARE stmt_jidx;

-- ── 4. station: add latitude & longitude ─────────────────────
SET @has_lat = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'station'
      AND COLUMN_NAME  = 'latitude'
);
SET @sql_lat = IF(@has_lat = 0,
    'ALTER TABLE station ADD COLUMN latitude DECIMAL(9,6) NULL, ADD COLUMN longitude DECIMAL(9,6) NULL',
    'SELECT "station coordinates already exist" AS info'
);
PREPARE stmt_lat FROM @sql_lat;
EXECUTE stmt_lat;
DEALLOCATE PREPARE stmt_lat;

-- ── 5. route: ensure distance_km is DECIMAL(10,2) ────────────
SET @dist_type = (
    SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'route'
      AND COLUMN_NAME  = 'distance_km'
);
SET @sql_dist = IF(@dist_type <> 'decimal(10,2)',
    'ALTER TABLE route MODIFY COLUMN distance_km DECIMAL(10,2)',
    'SELECT "route.distance_km is already DECIMAL(10,2)" AS info'
);
PREPARE stmt_dist FROM @sql_dist;
EXECUTE stmt_dist;
DEALLOCATE PREPARE stmt_dist;

SELECT 'Migration 004 completed successfully' AS result;
