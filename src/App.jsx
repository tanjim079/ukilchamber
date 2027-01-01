import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { lazy, Suspense, useState } from "react";
import Navbar from "./components/common/Navbar";
import Footer from "./components/common/Footer";
import ClientLogin from "./pages/ClientLogin";
import LawyerLogin from "./pages/LawyerLogin";
import ClientSignup from "./pages/ClientSignup";
import LawyerSignup from "./pages/LawyerSignup";
import LawyerList from "./pages/LawyerList";
import LegalResources from "./pages/LegalResources";
import LegalAssistant from "./pages/LegalAssistant";
import Messages from "./pages/Messages";
import LawyerProfile from "./pages/LawyerProfile";
import NotFound from "./pages/NotFound";
import ChatbotIcon from "./components/chatbot/ChatbotIcon";
import ChatInterface from "./components/chatbot/ChatInterface";
import HelpCenterIcon from "./components/chatbot/HelpCenterIcon";
import HelpCenter from "./components/support/HelpCenter";
//import BookingPage from "./components/booking/BookingPage";
import ContactPage from "./pages/ContactPage";
import FAQPage from "./pages/FAQPage";
import Home from "./pages/Home";
import { NotificationProvider } from "./contexts/NotificationContext";
import { AuthProvider } from "./contexts/AuthContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import './App.css';
import Blog from "./pages/Blog";
import AuthCallback from "./pages/AuthCallback"
import EditProfile from "./pages/EditProfile"
import CompleteProfile from "./pages/CompleteProfile";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import GuestRoute from "./components/auth/GuestRoute";
import PageSpinner from "./components/common/PageSpinner";

// Pages behind a sign-in load when they are opened, so a visitor does not download them.
const UserProfile = lazy(() => import("./pages/UserProfile"));
const EditLawyerProfile = lazy(() => import("./pages/EditLawyerProfile"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const BookConsultation = lazy(() => import("./pages/BookConsultation"));
const LawyerBookings = lazy(() => import("./pages/LawyerBookings"));
const ChatPage = lazy(() => import("./pages/chatPage"));
const ClientMessages = lazy(() => import("./pages/ClientMessages"));
const AdminLayout = lazy(() => import("./layouts/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminLawyers = lazy(() => import("./pages/admin/AdminLawyers"));
const AdminLawyer = lazy(() => import("./pages/admin/AdminLawyer"));
const AdminClients = lazy(() => import("./pages/admin/AdminClients"));
const AdminActivity = lazy(() => import("./pages/admin/AdminActivity"));
const Payments = lazy(() => import("./components/dashboard/Payment"));
const Notifications = lazy(() => import("./pages/Notifications"));
const AdminBookings = lazy(() => import("./pages/admin/AdminBookings"));
const AdminRequests = lazy(() => import("./pages/admin/AdminRequests"));
const AdminRefunds = lazy(() => import("./pages/admin/AdminRefunds"));

// Simple Layout component with Chatbot
const Layout = ({ children, assistant = false }) => {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const toggleChat = () => setIsChatOpen(!isChatOpen);

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Navbar />
      <main className="flex-grow pt-16">
        {!assistant && <HelpCenterIcon />}
        {!assistant && <ChatbotIcon onClick={toggleChat} />}
        {isChatOpen && <ChatInterface onClose={toggleChat} />}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">{children}</div>
      </main>
      <Footer />
    </div>
  );
};

const CLIENT = ["client"];
const LAWYER = ["lawyer"];
const ADMIN = ["super_admin", "admin"];

// Old chat links: one page per conversation now, and lists on the page of each role.
const OldChatLink = () => {
  const conversation = new URLSearchParams(useLocation().search).get("conversation");
  return <Navigate to={conversation ? `/chat/${conversation}` : "/messages"} replace />;
};
const OldMessageLink = () => <Navigate to={`/lawyers/${useParams().id}`} replace />;

const App = () => {
  return (
    <Router>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <Suspense fallback={<PageSpinner />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/client-login" element={<GuestRoute><ClientLogin /></GuestRoute>} />
              <Route path="/lawyer-login" element={<GuestRoute><LawyerLogin /></GuestRoute>} />
              <Route path="/client-signup" element={<GuestRoute><ClientSignup /></GuestRoute>} />
              <Route path="/lawyer-signup" element={<GuestRoute><LawyerSignup /></GuestRoute>} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/complete-profile" element={<ProtectedRoute profileOptional><CompleteProfile /></ProtectedRoute>} />
              <Route path="/help" element={<HelpCenter />} />
              <Route path="/signup" element={<Navigate to="/client-signup" />} />
              <Route path="/login" element={<Navigate to="/client-login" />} />
              <Route path="/lawyer/bookings" element={<ProtectedRoute roles={LAWYER} statuses={["approved", "pending"]} loginPath="/lawyer-login"><LawyerBookings/></ProtectedRoute>}/>
              <Route path="/" element={<Layout><Home /></Layout>} />
              <Route path="/lawyers" element={<Layout><LawyerList /></Layout>} />
              <Route path="/lawyers/:id" element={<Layout><LawyerProfile /></Layout>} />
              <Route path="/legal-resources" element={<Layout><LegalResources /></Layout>} />
              <Route path="/legal-assistant" element={<Layout assistant><LegalAssistant /></Layout>} />
              <Route path="/contact" element={<Layout><ContactPage /></Layout>} />
              <Route path="/faq" element={<Layout><FAQPage /></Layout>} />
              <Route path="/blog" element={<Layout><Blog /></Layout>} />
              <Route path="/lawyers/:id/book" element={<BookConsultation />} />
              <Route path="/chat" element={<OldChatLink />}/>
              <Route path="/chat/:id" element={<ProtectedRoute roles={[...CLIENT, ...LAWYER]}><ChatPage /></ProtectedRoute>} />
              <Route path="/client-messages" element={<ProtectedRoute roles={CLIENT}><ClientMessages /></ProtectedRoute>} />

              {/* Protected Routes */}
              <Route path="/dashboard" element={<ProtectedRoute roles={LAWYER} loginPath="/lawyer-login"><Dashboard /></ProtectedRoute>} />
              <Route path="/payments" element={<ProtectedRoute roles={LAWYER} loginPath="/lawyer-login"><Payments /></ProtectedRoute>} />
              <Route path="/edit-profile" element={<ProtectedRoute roles={CLIENT}><EditProfile /></ProtectedRoute>} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/profile" element={<ProtectedRoute roles={CLIENT}><Layout><UserProfile /></Layout></ProtectedRoute>} />
              <Route path="/messages" element={<ProtectedRoute roles={[...CLIENT, ...LAWYER]}><Messages /></ProtectedRoute>} />
              <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
              <Route path="/messages/:id" element={<OldMessageLink />} />

              <Route path="/lawyer/edit-profile" element={<ProtectedRoute roles={LAWYER} loginPath="/lawyer-login"><EditLawyerProfile /></ProtectedRoute>} />

              <Route path="/admin" element={<ProtectedRoute roles={ADMIN}><AdminLayout /></ProtectedRoute>}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="lawyers" element={<AdminLawyers />} />
                <Route path="lawyers/:id" element={<AdminLawyer />} />
                <Route path="lawyer-verifications" element={<AdminLawyers queue />} />
                <Route path="clients" element={<AdminClients />} />
                <Route path="bookings" element={<AdminBookings key="bookings" />} />
                <Route path="consultations" element={<AdminBookings key="consultations" consultations />} />
                <Route path="reschedule-requests" element={<AdminRequests key="reschedule" kind="reschedule" />} />
                <Route path="cancellation-requests" element={<AdminRequests key="cancellation" kind="cancellation" />} />
                <Route path="refund-requests" element={<AdminRefunds />} />
                <Route path="activity-logs" element={<ProtectedRoute roles={["super_admin"]}><AdminActivity /></ProtectedRoute>} />
              </Route>
              {/* Fallback */}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </Router>
  );
};

export default App;
