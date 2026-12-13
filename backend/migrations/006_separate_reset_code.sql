-- ============================================================
-- Migration 006 — keep the password-reset code apart from the OTP
-- Idempotent: safe to run more than once.
--
-- Before: forgot-password wrote its code into OTPCode, so asking for a reset
-- wiped a pending email-verification code (and the other way round).
-- Now:   ResetCode / ResetCodeExpiryDate hold the reset code (FR-21);
--        OTPCode / OTPCodeExpiryDate are only for verification (FR-04).
-- ============================================================

USE railway;

SET @has_reset = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'ResetCode'
);
SET @sql_reset = IF(@has_reset = 0,
    'ALTER TABLE users ADD COLUMN ResetCode VARCHAR(10) NULL AFTER OTPCodeExpiryDate, ADD COLUMN ResetCodeExpiryDate BIGINT UNSIGNED NULL AFTER ResetCode',
    'SELECT "users.ResetCode already exists" AS info'
);
PREPARE stmt_reset FROM @sql_reset;
EXECUTE stmt_reset;
DEALLOCATE PREPARE stmt_reset;
