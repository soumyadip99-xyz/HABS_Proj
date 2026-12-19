-- Migration 001: email verification (OTP), profile photos, server-side logout.
-- Applied by:  cd backend && npm run migrate      (safe to run again - applied files are skipped)
-- Does NOT delete or change any existing rows except marking existing accounts as email-verified.

ALTER TABLE users
  ADD COLUMN profile_photo      VARCHAR(255) NULL AFTER phone,
  ADD COLUMN is_email_verified  TINYINT(1)   NOT NULL DEFAULT 0 AFTER is_active,
  ADD COLUMN token_version      INT          NOT NULL DEFAULT 0 AFTER is_email_verified;

-- Accounts that exist before this upgrade (demo data, admin-created doctors, earlier registrations)
-- are treated as verified so nobody is locked out. Only NEW patient registrations need an OTP.
UPDATE users SET is_email_verified = 1;

CREATE TABLE email_otps (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  otp_hash     CHAR(64) NOT NULL,                 -- HMAC-SHA256 of the code, never the code itself
  expires_at   DATETIME NOT NULL,
  attempts     TINYINT NOT NULL DEFAULT 0,        -- wrong guesses for the current code
  last_sent_at DATETIME NOT NULL,
  send_count   INT NOT NULL DEFAULT 1,            -- codes sent inside the current one-hour window
  window_start DATETIME NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_otp_user (user_id),
  KEY idx_otp_expires (expires_at),
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
