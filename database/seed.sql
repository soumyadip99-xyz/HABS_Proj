-- Sample data. Run AFTER schema.sql.
-- Demo logins (change them before any real use):
--   Admin   : admin@hospital.com            / Admin@123
--   Doctors : <see list below>              / Doctor@123
--   Patients: rahul@example.com, anita@example.com / Patient@123
USE hospital_db;

INSERT INTO departments (id, name, description, icon) VALUES
 (1,'Cardiology','Heart care: ECG, echocardiography, blood pressure and cholesterol management.','bi-heart-pulse'),
 (2,'Neurology','Diagnosis and treatment of brain, spine and nerve conditions such as migraine and epilepsy.','bi-lightning-charge'),
 (3,'Orthopedics','Bone, joint and muscle care including fractures, arthritis and sports injuries.','bi-bandaid'),
 (4,'Dermatology','Skin, hair and nail treatment for acne, allergies, eczema and infections.','bi-droplet'),
 (5,'Pediatrics','Complete healthcare for newborns, infants, children and teenagers, including vaccination.','bi-balloon-heart'),
 (6,'General Medicine','First point of care for fever, infections, diabetes, thyroid and routine health check-ups.','bi-clipboard2-pulse'),
 (7,'Gynecology','Women''s health, pregnancy care and reproductive health services.','bi-gender-female'),
 (8,'Dentistry','Dental check-ups, cleaning, fillings, root canal and cosmetic dentistry.','bi-emoji-smile');

-- Passwords are bcrypt hashes (cost 10).
INSERT INTO users (id, name, email, password_hash, role, phone) VALUES
 (1,'Hospital Admin','admin@hospital.com','$2b$10$q9pLk.b1CVcftbmyzZSQ1uXFWphKoGzFdSDKBGDg7cv3HtUD7USZu','admin','9000000001'),
 (2,'Dr. Arindam Sen','arindam.sen@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000002'),
 (3,'Dr. Meera Iyer','meera.iyer@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000003'),
 (4,'Dr. Rajesh Kulkarni','rajesh.kulkarni@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000004'),
 (5,'Dr. Sneha Banerjee','sneha.banerjee@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000005'),
 (6,'Dr. Farhan Ahmed','farhan.ahmed@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000006'),
 (7,'Dr. Kavita Rao','kavita.rao@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000007'),
 (8,'Dr. Priya Mukherjee','priya.mukherjee@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000008'),
 (9,'Dr. Sourav Das','sourav.das@hospital.com','$2b$10$0MYuEHGg/6W4VQFjjhNcV.1X6gd29QMtXLq6txPo5kShngGo0Q5FO','doctor','9000000009'),
 (10,'Rahul Sharma','rahul@example.com','$2b$10$tTgR7Qm4zoCJNg6Y.ASVye8OYGMxr.I87dPsKztMO8aUeyH6gwcry','patient','9100000010'),
 (11,'Anita Roy','anita@example.com','$2b$10$tTgR7Qm4zoCJNg6Y.ASVye8OYGMxr.I87dPsKztMO8aUeyH6gwcry','patient','9100000011');

INSERT INTO patients (id, user_id, date_of_birth, gender, blood_group, address) VALUES
 (1,10,'2000-05-14','Male','B+','Kolkata, West Bengal'),
 (2,11,'1995-11-02','Female','O+','Howrah, West Bengal');

INSERT INTO doctors (id, user_id, department_id, qualification, specialization, experience_years, consultation_fee, slot_duration_minutes, bio) VALUES
 (1,2,1,'MD, DM (Cardiology)','Cardiology',15,800,30,'Senior cardiologist focusing on preventive heart care, hypertension and heart-failure management.'),
 (2,3,2,'MD, DM (Neurology)','Neurology',12,900,30,'Treats migraine, epilepsy, stroke recovery and nerve disorders with a patient-first approach.'),
 (3,4,3,'MS (Orthopedics)','Orthopedics',18,700,30,'Joint-replacement and sports-injury specialist with a strong focus on non-surgical recovery.'),
 (4,5,4,'MD (Dermatology)','Dermatology',9,600,30,'Skin and hair specialist treating acne, eczema, pigmentation and allergies.'),
 (5,6,5,'MD (Pediatrics)','Pediatrics',11,500,30,'Child-health specialist covering growth, nutrition, vaccination and common childhood illnesses.'),
 (6,7,6,'MBBS, MD (Medicine)','General Medicine',14,400,30,'Family physician for fever, infections, diabetes, thyroid and routine health check-ups.'),
 (7,8,7,'MS (Obstetrics & Gynecology)','Gynecology',13,700,30,'Provides antenatal care, safe delivery support and women''s wellness services.'),
 (8,9,8,'BDS, MDS','Dentistry',8,500,30,'Dental surgeon for check-ups, root canal treatment, fillings and smile makeovers.');

-- Mon-Fri 10:00-16:00 for every doctor
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time)
SELECT d.id, w.day, '10:00:00', '16:00:00'
FROM doctors d
CROSS JOIN (SELECT 1 AS day UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5) w;

-- Saturday 10:00-13:00 for some doctors
INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time)
SELECT d.id, 6, '10:00:00', '13:00:00' FROM doctors d WHERE d.id IN (1,3,5,6);
