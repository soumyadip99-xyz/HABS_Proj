-- Migration 005: doctor leave (time off) and hospital-wide holidays. Both block booking.
-- Apply with:  cd backend && npm run migrate
CREATE TABLE doctor_time_off (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id  INT NOT NULL,
  start_date DATE NOT NULL,
  end_date   DATE NOT NULL,
  reason     VARCHAR(200) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_off_doctor (doctor_id, start_date, end_date),
  CONSTRAINT fk_off_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE,
  CONSTRAINT chk_off_range CHECK (end_date >= start_date)
) ENGINE=InnoDB;

CREATE TABLE hospital_holidays (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  holiday_date DATE NOT NULL,
  name         VARCHAR(120) NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_holiday_date (holiday_date)
) ENGINE=InnoDB;
