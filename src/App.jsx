import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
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
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { LanguageProvider } from "./contexts/LanguageContext";
import './App.css';
import Blog from "./pages/Blog";
import BookConsultation from "./pages/BookConsultation";
import LawyerBookings from "./pages/LawyerBookings";
import ChatSystem from "./pages/ChatSystem";
import ChatPage from "./pages/chatPage";
import ClientMessages from "./pages/ClientMessages";
import AuthCallback from "./pages/AuthCallback"
import EditProfile from "./pages/EditProfile"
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

// Simple Protected Route
const ProtectedRoute = ({ children, allowedRoles = [], loginPath = "/client-login" }) => {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading)
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-32 w-32 border-t-2 border-b-2 border-blue-500"></div>
      </div>
    );

  if (!isAuthenticated)
    return <Navigate to={loginPath} replace state={{ from: location.pathname + location.search }} />;

  const role = user?.user_metadata?.role;

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to="/" />;
  }

  return children;
};

const App = () => {
  return (
    <Router>
      <LanguageProvider>
        <AuthProvider>
          <NotificationProvider>
            <Routes>
              {/* Public Routes */}
              <Route path="/client-login" element={<ClientLogin />} />
              <Route path="/lawyer-login" element={<LawyerLogin />} />
              <Route path="/client-signup" element={<ClientSignup />} />
              <Route path="/lawyer-signup" element={<LawyerSignup />} />
              <Route path="/help" element={<HelpCenter />} />
              <Route path="/signup" element={<Navigate to="/client-signup" />} />
              <Route path="/login" element={<Navigate to="/client-login" />} />
              <Route path="/lawyer/bookings" element={<ProtectedRoute loginPath="/lawyer-login"><LawyerBookings/></ProtectedRoute>}/>
              <Route path="/" element={<Layout><Home /></Layout>} />
              <Route path="/lawyers" element={<Layout><LawyerList /></Layout>} />
              <Route path="/lawyers/:id" element={<Layout><LawyerProfile /></Layout>} />
              <Route path="/legal-resources" element={<Layout><LegalResources /></Layout>} />
              <Route path="/legal-assistant" element={<Layout assistant><LegalAssistant /></Layout>} />
              <Route path="/contact" element={<Layout><ContactPage /></Layout>} />
              <Route path="/faq" element={<Layout><FAQPage /></Layout>} />
              <Route path="/blog" element={<Layout><Blog /></Layout>} />
              <Route path="/lawyers/:id/book" element={<BookConsultation />} />
              <Route path="/chat" element={<ProtectedRoute><ChatSystem/></ProtectedRoute>}/>
              <Route path="/chat/:id" element={<ProtectedRoute><ChatPage /></ProtectedRoute>} />
              <Route path="/client-messages" element={<ProtectedRoute><ClientMessages /></ProtectedRoute>} />

              {/* Protected Routes */}
              <Route path="/dashboard" element={<ProtectedRoute loginPath="/lawyer-login"><Dashboard /></ProtectedRoute>} />
              <Route path="/payments" element={<ProtectedRoute loginPath="/lawyer-login"><Payments /></ProtectedRoute>} />
              <Route path="/edit-profile" element={<ProtectedRoute><EditProfile /></ProtectedRoute>} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/profile" element={<ProtectedRoute><Layout><UserProfile /></Layout></ProtectedRoute>} />
              <Route path="/messages" element={<ProtectedRoute><Layout><Messages /></Layout></ProtectedRoute>} />
              <Route path="/messages/:id" element={<ProtectedRoute><Layout><Messages /></Layout></ProtectedRoute>} />

              <Route path="/lawyer/edit-profile" element={<ProtectedRoute loginPath="/lawyer-login"><EditLawyerProfile /></ProtectedRoute>} />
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
