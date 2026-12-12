-- ============================================================
-- Migration 005 — Keep cancelled tickets and free their seats
-- Safe & idempotent: checks INFORMATION_SCHEMA before altering.
--
-- Why: UNIQUE(seat_id, journey_id) also covered cancelled tickets, so a
-- cancelled seat could only be sold again by overwriting the old ticket row.
-- That moved the row to the new booking and erased the first passenger's
-- ticket history.
--
-- What: the uniqueness moves to a generated column that is NULL for cancelled
-- tickets. A unique key ignores NULL, so any number of cancelled tickets may
-- exist per seat and journey, but at most one valid one.
--
-- VIRTUAL (not STORED): MySQL refuses a stored generated column on columns
-- whose foreign key uses ON UPDATE CASCADE, and seat_id and journey_id do.
--
-- No row is changed or deleted. The new key is added before the old one is
-- dropped, so a seat is never left unprotected.
-- ============================================================

USE railway;

-- ── 1. ticket: add the generated key column ───────────────────
SET @has_col = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'ticket'
      AND COLUMN_NAME  = 'active_seat_key'
);
SET @sql_col = IF(COALESCE(@has_col, 0) = 0,
    'ALTER TABLE ticket ADD COLUMN active_seat_key VARCHAR(64) GENERATED ALWAYS AS (IF(status <> ''cancelled'', CONCAT(journey_id, '':'', seat_id), NULL)) VIRTUAL',
    'SELECT "ticket.active_seat_key already exists" AS info'
);
PREPARE stmt_col FROM @sql_col;
EXECUTE stmt_col;
DEALLOCATE PREPARE stmt_col;

-- ── 2. ticket: one valid ticket per seat and journey ──────────
SET @has_idx = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'ticket'
      AND INDEX_NAME   = 'uq_active_seat_journey'
);
SET @sql_idx = IF(COALESCE(@has_idx, 0) = 0,
    'ALTER TABLE ticket ADD UNIQUE KEY uq_active_seat_journey (active_seat_key)',
    'SELECT "uq_active_seat_journey already exists" AS info'
);
PREPARE stmt_idx FROM @sql_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;

-- ── 3. ticket: drop the old key (it blocked rebooking a cancelled seat) ──
SET @has_old = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME   = 'ticket'
      AND INDEX_NAME   = 'uq_seat_journey'
);
SET @sql_old = IF(COALESCE(@has_old, 0) > 0,
    'ALTER TABLE ticket DROP INDEX uq_seat_journey',
    'SELECT "uq_seat_journey already removed" AS info'
);
PREPARE stmt_old FROM @sql_old;
EXECUTE stmt_old;
DEALLOCATE PREPARE stmt_old;

SELECT 'Migration 005 completed successfully' AS result;
