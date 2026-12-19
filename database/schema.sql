-- ============================================================
-- Hospital Appointment Booking System - MySQL / MariaDB schema
-- Import with phpMyAdmin (XAMPP) or MySQL Workbench.
-- WARNING: re-running this file drops and recreates all tables.
-- ============================================================
CREATE DATABASE IF NOT EXISTS hospital_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hospital_db;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS appointments;
DROP TABLE IF EXISTS doctor_schedules;
DROP TABLE IF EXISTS doctors;
DROP TABLE IF EXISTS patients;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS departments;
SET FOREIGN_KEY_CHECKS = 1;

-- 1) departments -------------------------------------------------
CREATE TABLE departments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  description VARCHAR(500) NULL,
  icon        VARCHAR(60)  NOT NULL DEFAULT 'bi-hospital',   -- Bootstrap Icons class
  is_active   TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_department_name (name)
) ENGINE=InnoDB;

-- 2) users (login accounts for patient / doctor / admin) ----------
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('patient','doctor','admin') NOT NULL DEFAULT 'patient',
  phone         VARCHAR(20)  NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_email (email),
  KEY idx_user_role (role)
) ENGINE=InnoDB;

-- 3) patients (extra profile data) --------------------------------
CREATE TABLE patients (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  user_id       INT NOT NULL,
  date_of_birth DATE NULL,
  gender        ENUM('Male','Female','Other') NULL,
  blood_group   VARCHAR(5)   NULL,
  address       VARCHAR(255) NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_patient_user (user_id),
  CONSTRAINT fk_patient_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 4) doctors (extra profile data) ---------------------------------
CREATE TABLE doctors (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  user_id               INT NOT NULL,
  department_id         INT NOT NULL,
  qualification         VARCHAR(150) NOT NULL,
  specialization        VARCHAR(100) NOT NULL,
  experience_years      INT NOT NULL DEFAULT 0,
  consultation_fee      DECIMAL(10,2) NOT NULL DEFAULT 0,
  slot_duration_minutes INT NOT NULL DEFAULT 30,
  bio                   VARCHAR(1000) NULL,
  photo_url             VARCHAR(500)  NULL,
  is_active             TINYINT(1) NOT NULL DEFAULT 1,
  created_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doctor_user (user_id),
  KEY idx_doctor_department (department_id),
  CONSTRAINT fk_doctor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_doctor_department FOREIGN KEY (department_id) REFERENCES departments(id)
) ENGINE=InnoDB;

-- 5) doctor_schedules (one working window per weekday) ------------
CREATE TABLE doctor_schedules (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id   INT NOT NULL,
  day_of_week TINYINT NOT NULL,          -- 0 = Sunday ... 6 = Saturday
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_doctor_day (doctor_id, day_of_week),
  CONSTRAINT fk_schedule_doctor FOREIGN KEY (doctor_id) REFERENCES doctors(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6) appointments --------------------------------------------------
-- slot_lock is 1 while an appointment "occupies" its slot
-- (Pending / Confirmed / Completed) and NULL once it is Cancelled or Rejected.
-- MySQL allows many NULLs in a UNIQUE index, so the UNIQUE key below blocks
-- double booking but lets a cancelled slot be booked again.
CREATE TABLE appointments (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  patient_id       INT NOT NULL,
  doctor_id        INT NOT NULL,
  appointment_date DATE NOT NULL,
  appointment_time TIME NOT NULL,
  reason           VARCHAR(500) NULL,
  status           ENUM('Pending','Confirmed','Rejected','Cancelled','Completed') NOT NULL DEFAULT 'Pending',
  doctor_note      VARCHAR(500) NULL,
  slot_lock        TINYINT GENERATED ALWAYS AS (CASE WHEN status IN ('Pending','Confirmed','Completed') THEN 1 ELSE NULL END) STORED,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_appt_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE CASCADE,
  CONSTRAINT fk_appt_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(id)  ON DELETE CASCADE,
  UNIQUE KEY uq_doctor_slot (doctor_id, appointment_date, appointment_time, slot_lock),
  KEY idx_appt_patient_date (patient_id, appointment_date),
  KEY idx_appt_doctor_date (doctor_id, appointment_date),
  KEY idx_appt_status (status)
) ENGINE=InnoDB;
