Hospital – Appointment Booking System

A full-stack hospital management and online appointment booking platform. CarePoint provides a public hospital website and a role-based appointment management system for Patients, Doctors, and Administrators.

The platform allows patients to search for doctors, check available time slots, book appointments, manage medical records, and receive notifications. Doctors can manage appointments, prescriptions, schedules, and patient information, while administrators can manage hospital operations.


✨ Features

🌐 Public Hospital Website

- Modern and responsive hospital homepage.
- About Us, Services, Doctors, and Contact pages.
- Browse hospital departments and doctors without logging in.
- Doctor search with filters and sorting.
- Public doctor ratings and reviews.
- Easy access to appointment booking.

👤 Patient Dashboard

- Patient registration and secure login.
- Email verification using OTP.
- Search doctors by name, department, specialization, fees, experience, and ratings.
- Check available appointment dates and time slots.
- Book and cancel appointments.
- View appointment history and status.
- Manage personal profile and upload profile photos.
- Maintain personal medical history.
- View prescriptions and download prescription PDFs.
- Receive real-time notifications and appointment reminders.
- Submit reviews after completed appointments.
- Download appointment confirmation PDFs.

👨‍⚕️ Doctor Dashboard

- Secure doctor login.
- View dashboard statistics.
- Manage pending appointment requests.
- Accept or reject appointment requests.
- Mark appointments as completed.
- View patient details associated with their appointments.
- Access patient medical history when authorized.
- Create and manage prescriptions.
- Manage weekly availability and working hours.
- Apply for leave and manage time off.
- Upload and update profile photos.
- Receive real-time notifications.

🛠️ Admin Dashboard

- Secure administrator login.
- View hospital statistics and dashboard information.
- Add, update, and manage doctors.
- Manage hospital departments.
- View and search patients.
- View and manage appointments.
- Update appointment statuses.
- Manage hospital holidays.
- Moderate patient reviews.
- Monitor hospital activities.

🔐 Security Features

- JWT-based authentication.
- Role-based authorization (Patient, Doctor, Admin).
- Password hashing using bcryptjs.
- Email OTP verification.
- Rate limiting for authentication and upload endpoints.
- Parameterized SQL queries to prevent SQL injection.
- Server-side appointment validation.
- Prevention of double booking using database transactions.
- Secure logout with token version invalidation.
- Protected medical records and prescription access.
- Image upload validation using MIME types and file signatures.
- Private real-time notification rooms.

💻 Technology Stack

Frontend

Technology | Purpose
React 18 | UI development
Vite | Development server and build tool
Bootstrap 5 | Responsive styling
React Router | Client-side routing
Axios | API communication

Backend

Technology | Purpose
Node.js | JavaScript runtime
Express.js | REST API development
JWT | Authentication
bcryptjs | Password hashing
Socket.IO | Real-time notifications
Nodemailer | Email OTP verification
PDFKit | PDF generation
express-rate-limit | API rate limiting

Database & Tools

Technology | Purpose
MySQL / MariaDB | Database
XAMPP | Local database environment
phpMyAdmin | Database management
Git & GitHub | Version control

📁 Project Structure

text

carepoint-hospital/
│
├── database/
│   ├── schema.sql
│   ├── seed.sql
│   └── migrations/
│
├── backend/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── scripts/
│   ├── uploads/
│   ├── server.js
│   ├── package.json
│   └── .env.example
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   │   ├── public/
│   │   │   ├── patient/
│   │   │   ├── doctor/
│   │   │   └── admin/
│   │   ├── layouts/
│   │   ├── services/
│   │   ├── context/
│   │   └── routes/
│   └── package.json
│
├── README.md
├── PROGRESS.md
└── TESTING.md


⚙️ Installation & Setup

1. Prerequisites

Install the following software before starting:

- Node.js 18 or newer
- npm
- XAMPP (MySQL/MariaDB)
- VS Code (recommended)
- Git

2. Clone the Repository

bash

git clone https://github.com/YOUR_USERNAME/carepoint-hospital.git

cd carepoint-hospital


Replace YOUR_USERNAME with your GitHub username.

3. Set Up the Database

1. Open XAMPP Control Panel.
2. Start MySQL.
3. Open phpMyAdmin:http://localhost/phpmyadmin
4. Import database/schema.sql.
5. Import database/seed.sql.
6. Run the backend migration command in the next section.

Important: Importing schema.sql again will recreate the database and remove existing data. Back up your database before doing this.

4. Configure the Backend

Open a terminal:

bash

cd backend
npm install


Create the environment file:

bash

cp .env.example .env


For Windows PowerShell:

powershell

Copy-Item .env.example .env


Generate a secure JWT secret:

bash

npm run gen-secret


Copy the generated secret into backend/.env.

Configure your database credentials:

env

PORT=5000
JWT_SECRET=your_generated_secret

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=hospital_db
DB_PORT=3306


Use your actual MySQL password if you have configured one.

Apply database migrations:

bash

npm run migrate


Run backend tests:

bash

npm test


Start the backend:

bash

npm start


Expected output:

text

API running on port 5000
MySQL connected


5. Configure Email OTP (Optional for Local Testing)

To enable real Gmail OTP delivery:

1. Enable 2-Step Verification on your Google account.
2. Generate a Google App Password.
3. Add the following settings to backend/.env:

env

SMTP_USER=your_email@gmail.com
SMTP_PASS=your_16_character_app_password
MAIL_FROM=your_email@gmail.com


For local development without Gmail, use:

env

EMAIL_DEV_CONSOLE=true


The OTP will be printed in the backend terminal instead of being sent by email.

Never upload your .env file or email credentials to GitHub.

6. Start the Frontend

Open another terminal:

bash

cd frontend
npm install
npm run dev


Open the application:

http://localhost:5173

The public hospital homepage will be displayed first.

🔑 Demo Login Credentials

The following accounts are provided by the sample database seed.

Role | Email | Password
Admin | admin@hospital.com | Admin@123
Doctor | arindam.sen@hospital.com | Doctor@123
Doctor | meera.iyer@hospital.com | Doctor@123
Patient | rahul@example.com | Patient@123
Patient | anita@example.com | Patient@123

Additional seeded doctors:

- rajesh.kulkarni@hospital.com
- sneha.banerjee@hospital.com
- farhan.ahmed@hospital.com
- kavita.rao@hospital.com
- priya.mukherjee@hospital.com
- sourav.das@hospital.com

Password: Doctor@123

These credentials are for local demonstration only. Change or remove all demo accounts before deploying the project publicly.

🔄 Appointment Workflow

The appointment management system follows this workflow:

text

Patient Login
     |
     v
Select Department
     |
     v
Select Doctor
     |
     v
Choose Appointment Date
     |
     v
Select Available Time Slot
     |
     v
Confirm Appointment
     |
     v
Pending Request
     |
     v
Doctor Reviews Request
     |
     +-------------------+
     |                   |
     v                   v
  Confirmed           Rejected
     |
     v
 Appointment
  Completed


Patients can cancel pending or confirmed appointments.

Cancelled and rejected appointments release their time slots for future bookings.

🔌 API Overview

The backend provides RESTful APIs.

Module | Main Endpoints
Authentication | /api/auth/register, /api/auth/login, /api/auth/logout
Doctors | /api/doctors, /api/doctors/:id
Departments | /api/departments
Patients | /api/patients/me
Appointments | /api/appointments
Schedules | /api/schedules
Notifications | /api/notifications
Medical Records | /api/medical
Reviews | /api/reviews
Administration | /api/admin
Contact | /api/contact

Backend base URL:

text

http://localhost:5000/api


For complete endpoint details, refer to the backend routes and controllers.

🛡️ Important System Rules

- Patients can access only their own personal records and appointments.
- Doctors can access only appointments assigned to them.
- Doctors can access patient medical records only through their own confirmed or completed appointments.
- Only authorized users can create or modify prescriptions.
- Appointment booking is validated on the backend.
- Database transactions and unique constraints prevent double booking.
- Doctors cannot change working hours in a way that conflicts with existing appointments without resolving those bookings.
- Admin access is restricted to administrative operations.
- Passwords are never stored as plain text.

🧪 Testing

Before using the project, run:

bash

cd backend
npm test
npm run smoke


Then follow the manual testing instructions in:

text

TESTING.md


Note: Automated tests and syntax checks do not guarantee that every feature works with a real MySQL database. Verify the database connection, migrations, authentication, appointment booking, notifications, and PDF downloads on your own machine.

📌 Current Development Status

CarePoint is currently being developed in phases.

Some implemented features include:

- Public hospital website.
- Patient, Doctor, and Admin dashboards.
- JWT authentication and role-based access.
- Appointment booking and cancellation.
- Email OTP verification.
- Real-time notifications.
- Medical history and prescriptions.
- PDF generation.
- Doctor schedules and leave management.
- Patient reviews and ratings.
- Doctor search and filtering.

Some integrations, including Cloudinary storage, still require testing against real external accounts.

For the latest development progress, check:

- PROGRESS.md
- TESTING.md

🚀 Future Improvements

Planned improvements may include:

- Online payment integration.
- Persistent contact form message storage.
- Enhanced hospital analytics.
- Improved deployment and cloud storage configuration.
- Additional automated integration tests.
- More advanced reporting and management features.
