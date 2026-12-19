-- Migration 002: in-app notifications + appointment reminders.
-- Apply with:  cd backend && npm run migrate
CREATE TABLE notifications (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  type           VARCHAR(40)  NOT NULL,
  title          VARCHAR(120) NOT NULL,
  message        VARCHAR(500) NOT NULL,
  appointment_id INT NULL,
  is_read        TINYINT(1) NOT NULL DEFAULT 0,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id, is_read, created_at),
  KEY idx_notif_cleanup (is_read, created_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notif_appt FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Remembers that a reminder was already sent, so it is never sent twice.
ALTER TABLE appointments ADD COLUMN reminder_sent_at DATETIME NULL;
