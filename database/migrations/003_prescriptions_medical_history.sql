-- Migration 003: medical history (one per patient) and prescriptions (one per appointment).
-- Apply with:  cd backend && npm run migrate
CREATE TABLE medical_history (
  id                  INT AUTO_INCREMENT PRIMARY KEY,
  patient_id          INT NOT NULL,
  allergies           VARCHAR(1000) NULL,
  chronic_conditions  VARCHAR(1000) NULL,
  past_surgeries      VARCHAR(1000) NULL,
  current_medications VARCHAR(1000) NULL,
  notes               VARCHAR(1000) NULL,
  updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_history_patient (patient_id),
  CONSTRAINT fk_history_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE prescriptions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL,
  patient_id     INT NOT NULL,
  doctor_id      INT NOT NULL,
  diagnosis      VARCHAR(500) NOT NULL,
  advice         VARCHAR(1000) NULL,
  follow_up_date DATE NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rx_appointment (appointment_id),   -- one prescription per appointment
  KEY idx_rx_patient (patient_id, created_at),
  KEY idx_rx_doctor (doctor_id, created_at),
  CONSTRAINT fk_rx_appt    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
  CONSTRAINT fk_rx_patient FOREIGN KEY (patient_id)     REFERENCES patients(id)     ON DELETE CASCADE,
  CONSTRAINT fk_rx_doctor  FOREIGN KEY (doctor_id)      REFERENCES doctors(id)      ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE prescription_items (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  prescription_id INT NOT NULL,
  medicine_name   VARCHAR(120) NOT NULL,
  dosage          VARCHAR(60)  NOT NULL,
  frequency       VARCHAR(60)  NOT NULL,
  duration        VARCHAR(60)  NOT NULL,
  instructions    VARCHAR(200) NULL,
  sort_order      TINYINT NOT NULL DEFAULT 0,
  KEY idx_item_rx (prescription_id, sort_order),
  CONSTRAINT fk_item_rx FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
) ENGINE=InnoDB;
