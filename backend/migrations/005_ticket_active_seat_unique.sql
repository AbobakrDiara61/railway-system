-- ============================================================
-- Migration 005 — double-booking guard that keeps booking history
-- Idempotent: safe to run more than once.
--
-- Before: UNIQUE (seat_id, journey_id) also covered CANCELLED tickets, so
-- re-booking a cancelled seat had to MOVE the old ticket row to the new
-- booking — the cancelled booking then lost its ticket and vanished from
-- the original passenger's history.
--
-- Now:   active_flag = 1 for live tickets and NULL for cancelled ones, and the
-- unique key is (seat_id, journey_id, active_flag). MySQL allows any number of
-- NULLs in a unique key, so a seat+journey can have one live ticket (NFR-R02)
-- and any number of cancelled ones.
-- ============================================================

USE railway;

SET @has_flag = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket' AND COLUMN_NAME = 'active_flag'
);
SET @sql_flag = IF(@has_flag = 0,
    "ALTER TABLE ticket ADD COLUMN active_flag TINYINT GENERATED ALWAYS AS (IF(status = 'cancelled', NULL, 1)) VIRTUAL",
    'SELECT "ticket.active_flag already exists" AS info'
);
PREPARE stmt_flag FROM @sql_flag;
EXECUTE stmt_flag;
DEALLOCATE PREPARE stmt_flag;

SET @key_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket'
      AND INDEX_NAME = 'uq_seat_journey' AND COLUMN_NAME = 'active_flag'
);
SET @sql_key = IF(@key_ok = 0,
    'ALTER TABLE ticket DROP INDEX uq_seat_journey, ADD UNIQUE KEY uq_seat_journey (seat_id, journey_id, active_flag)',
    'SELECT "uq_seat_journey already includes active_flag" AS info'
);
PREPARE stmt_key FROM @sql_key;
EXECUTE stmt_key;
DEALLOCATE PREPARE stmt_key;
