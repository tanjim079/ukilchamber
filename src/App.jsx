import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useParams } from "react-router-dom";
import { useState } from "react";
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
import UserProfile from "./pages/UserProfile";
import LawyerProfile from "./pages/LawyerProfile";
import EditLawyerProfile from "./pages/EditLawyerProfile";
import NotFound from "./pages/NotFound";
import Dashboard from "./pages/Dashboard";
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
import BookConsultation from "./pages/BookConsultation";
import LawyerBookings from "./pages/LawyerBookings";
import ChatPage from "./pages/chatPage";
import ClientMessages from "./pages/ClientMessages";
import AuthCallback from "./pages/AuthCallback"
import EditProfile from "./pages/EditProfile"
import CompleteProfile from "./pages/CompleteProfile";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import GuestRoute from "./components/auth/GuestRoute";
import AdminLayout from "./layouts/AdminLayout";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminLawyers from "./pages/admin/AdminLawyers";
import AdminLawyer from "./pages/admin/AdminLawyer";
import AdminClients from "./pages/admin/AdminClients";
import AdminActivity from "./pages/admin/AdminActivity";
import Payments from "./components/dashboard/Payment"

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
              <Route path="/lawyer/bookings" element={<ProtectedRoute roles={LAWYER} approved loginPath="/lawyer-login"><LawyerBookings/></ProtectedRoute>}/>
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
              <Route path="/messages/:id" element={<OldMessageLink />} />

              <Route path="/lawyer/edit-profile" element={<ProtectedRoute roles={LAWYER} loginPath="/lawyer-login"><EditLawyerProfile /></ProtectedRoute>} />

              <Route path="/admin" element={<ProtectedRoute roles={ADMIN}><AdminLayout /></ProtectedRoute>}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="lawyers" element={<AdminLawyers />} />
                <Route path="lawyers/:id" element={<AdminLawyer />} />
                <Route path="lawyer-verifications" element={<AdminLawyers queue />} />
                <Route path="clients" element={<AdminClients />} />
                <Route path="activity-logs" element={<ProtectedRoute roles={["super_admin"]}><AdminActivity /></ProtectedRoute>} />
              </Route>
              {/* Fallback */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </NotificationProvider>
        </AuthProvider>
      </LanguageProvider>
    </Router>
  );
};

export default App;
