import { Routes, Route, Link } from 'react-router-dom';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';

import Home from './pages/public/Home.jsx';
import About from './pages/public/About.jsx';
import Services from './pages/public/Services.jsx';
import Doctors from './pages/public/Doctors.jsx';
import DoctorDetails from './pages/public/DoctorDetails.jsx';
import Contact from './pages/public/Contact.jsx';
import Login from './pages/public/Login.jsx';
import Register from './pages/public/Register.jsx';
import VerifyEmail from './pages/public/VerifyEmail.jsx';
import MedicalHistory from './pages/patient/MedicalHistory.jsx';
import Prescriptions from './pages/patient/Prescriptions.jsx';
import PrescriptionDetail from './pages/patient/PrescriptionDetail.jsx';
import PrescriptionForm from './pages/doctor/PrescriptionForm.jsx';
import AdminReviews from './pages/admin/AdminReviews.jsx';
import AdminHolidays from './pages/admin/AdminHolidays.jsx';
import DoctorSchedule from './pages/doctor/DoctorSchedule.jsx';

import PatientOverview from './pages/patient/PatientOverview.jsx';
import BookAppointment from './pages/patient/BookAppointment.jsx';
import MyAppointments from './pages/patient/MyAppointments.jsx';
import Confirmation from './pages/patient/Confirmation.jsx';
import PatientProfile from './pages/patient/PatientProfile.jsx';

import DoctorOverview from './pages/doctor/DoctorOverview.jsx';
import DoctorAppointments from './pages/doctor/DoctorAppointments.jsx';
import DoctorProfile from './pages/doctor/DoctorProfile.jsx';

import AdminOverview from './pages/admin/AdminOverview.jsx';
import AdminDoctors from './pages/admin/AdminDoctors.jsx';
import AdminDepartments from './pages/admin/AdminDepartments.jsx';
import AdminPatients from './pages/admin/AdminPatients.jsx';
import AdminAppointments from './pages/admin/AdminAppointments.jsx';

function NotFound() {
  return (
    <div className="container py-5 text-center">
      <h1 className="display-5 fw-bold">Page not found</h1>
      <p className="text-muted">The page you are looking for does not exist.</p>
      <Link to="/" className="btn btn-primary">Back to home</Link>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      {/* PART A - public hospital website (no login needed) */}
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="services" element={<Services />} />
        <Route path="doctors" element={<Doctors />} />
        <Route path="doctors/:id" element={<DoctorDetails />} />
        <Route path="contact" element={<Contact />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* PART B - appointment management system (login required) */}
      <Route path="/patient" element={<ProtectedRoute roles={['patient']}><DashboardLayout role="patient" /></ProtectedRoute>}>
        <Route index element={<PatientOverview />} />
        <Route path="doctors" element={<Doctors embedded />} />
        <Route path="doctors/:id" element={<DoctorDetails />} />
        <Route path="book" element={<BookAppointment />} />
        <Route path="appointments" element={<MyAppointments />} />
        <Route path="confirmation/:id" element={<Confirmation />} />
        <Route path="profile" element={<PatientProfile />} />
        <Route path="medical-history" element={<MedicalHistory />} />
        <Route path="prescriptions" element={<Prescriptions />} />
        <Route path="prescriptions/:id" element={<PrescriptionDetail />} />
      </Route>

      <Route path="/doctor" element={<ProtectedRoute roles={['doctor']}><DashboardLayout role="doctor" /></ProtectedRoute>}>
        <Route index element={<DoctorOverview />} />
        <Route path="appointments" element={<DoctorAppointments />} />
        <Route path="appointments/:id/prescription" element={<PrescriptionForm />} />
        <Route path="schedule" element={<DoctorSchedule />} />
        <Route path="profile" element={<DoctorProfile />} />
      </Route>

      <Route path="/admin" element={<ProtectedRoute roles={['admin']}><DashboardLayout role="admin" /></ProtectedRoute>}>
        <Route index element={<AdminOverview />} />
        <Route path="doctors" element={<AdminDoctors />} />
        <Route path="departments" element={<AdminDepartments />} />
        <Route path="patients" element={<AdminPatients />} />
        <Route path="appointments" element={<AdminAppointments />} />
        <Route path="reviews" element={<AdminReviews />} />
        <Route path="holidays" element={<AdminHolidays />} />
      </Route>
    </Routes>
  );
}
