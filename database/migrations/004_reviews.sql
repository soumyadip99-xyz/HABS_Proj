-- Migration 004: doctor reviews (one review per completed appointment, moderated by the admin).
-- Apply with:  cd backend && npm run migrate
CREATE TABLE reviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL,
  patient_id     INT NOT NULL,
  doctor_id      INT NOT NULL,
  rating         TINYINT NOT NULL,
  comment        VARCHAR(1000) NULL,
  is_hidden      TINYINT(1) NOT NULL DEFAULT 0,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_appointment (appointment_id),
  KEY idx_review_doctor (doctor_id, is_hidden, created_at),
  CONSTRAINT fk_review_appt    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
  CONSTRAINT fk_review_patient FOREIGN KEY (patient_id)     REFERENCES patients(id)     ON DELETE CASCADE,
  CONSTRAINT fk_review_doctor  FOREIGN KEY (doctor_id)      REFERENCES doctors(id)      ON DELETE CASCADE,
  CONSTRAINT chk_review_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;
