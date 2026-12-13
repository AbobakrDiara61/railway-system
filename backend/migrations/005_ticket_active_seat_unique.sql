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

-- A database that ran the earlier draft of this migration has
-- uq_active_seat_journey / active_seat_key instead: replace them.
SET @has_draft_idx = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket' AND INDEX_NAME = 'uq_active_seat_journey'
);
SET @has_draft_col = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket' AND COLUMN_NAME = 'active_seat_key'
);

SET @key_ok = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket'
      AND INDEX_NAME = 'uq_seat_journey' AND COLUMN_NAME = 'active_flag'
);
SET @has_old_key = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ticket' AND INDEX_NAME = 'uq_seat_journey'
);
SET @sql_key = CASE
    WHEN @key_ok > 0 THEN 'SELECT "uq_seat_journey already includes active_flag" AS info'
    WHEN @has_old_key > 0 THEN 'ALTER TABLE ticket DROP INDEX uq_seat_journey, ADD UNIQUE KEY uq_seat_journey (seat_id, journey_id, active_flag)'
    ELSE 'ALTER TABLE ticket ADD UNIQUE KEY uq_seat_journey (seat_id, journey_id, active_flag)'
END;
PREPARE stmt_key FROM @sql_key;
EXECUTE stmt_key;
DEALLOCATE PREPARE stmt_key;

-- The new key is in place before the draft one is dropped
SET @sql_draft_idx = IF(@has_draft_idx > 0,
    'ALTER TABLE ticket DROP INDEX uq_active_seat_journey',
    'SELECT "no uq_active_seat_journey to drop" AS info'
);
PREPARE stmt_draft_idx FROM @sql_draft_idx;
EXECUTE stmt_draft_idx;
DEALLOCATE PREPARE stmt_draft_idx;

SET @sql_draft_col = IF(@has_draft_col > 0,
    'ALTER TABLE ticket DROP COLUMN active_seat_key',
    'SELECT "no active_seat_key to drop" AS info'
);
PREPARE stmt_draft_col FROM @sql_draft_col;
EXECUTE stmt_draft_col;
DEALLOCATE PREPARE stmt_draft_col;
