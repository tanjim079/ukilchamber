import { Link, NavLink, Outlet } from "react-router-dom";
import { AiOutlineHome } from "react-icons/ai";
import { Activity, CalendarClock, CalendarDays, CalendarX, ClipboardCheck, CreditCard, LayoutDashboard, LogOut, Mail, MessageCircleQuestion, MessagesSquare, Scale, SearchCheck, Undo2, UserX, Users, Wallet } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useLanguage } from "../contexts/LanguageContext";
import { useTranslation } from "../hooks/useTranslation";
import NotificationBell from "../components/notifications/NotificationBell";
import logo from "../assets/logo-dark.png";

const AdminLayout = () => {
  const { user, role, account, logout } = useAuth();
  const { language, changeLanguage } = useLanguage();
  const { t } = useTranslation();

  const links = [
    ["dashboard", "overview", LayoutDashboard],
    ["lawyer-verifications", "lawyerVerifications", ClipboardCheck],
    ["lawyers", "lawyers", Scale],
    ["clients", "clients", Users],
    ["bookings", "adminBookings", CalendarDays],
    ["consultations", "adminConsultations", MessagesSquare],
    ["reschedule-requests", "adminReschedules", CalendarClock],
    ["cancellation-requests", "adminCancellations", CalendarX],
    ["refund-requests", "adminRefunds", Undo2],
    ["chat-decisions", "adminChatDecisions", MessageCircleQuestion],
    ["contacts", "adminContacts", Mail],
    ...(account?.finance ? [["finance", "adminFinance", Wallet], ["payments", "adminPayments", CreditCard], ["reconciliation", "adminReconciliation", SearchCheck]] : []),
    ...(role === "super_admin" ? [["deletion-requests", "adminDeletions", UserX], ["activity-logs", "activityLog", Activity]] : []),
  ];

  return (
    <div className="min-h-screen bg-gray-100 lg:px-20">
      <header className="flex justify-between items-center p-4">
        <Link to="/" className="flex items-center gap-2 text-blue-600 hover:text-blue-500 font-medium bg-gray-100 px-3 py-2 rounded-lg shadow hover:bg-gray-200 transition">
          <AiOutlineHome className="text-xl" />
          <span className="hidden sm:inline">{t("home")}</span>
        </Link>
        <img src={logo} className="h-16 md:h-24" alt="" />
      </header>

      <div className="container mx-auto px-4 py-4">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
          <div className="min-w-0">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-800">{t("adminPanel")}</h1>
            <p className="text-gray-500 mt-1 break-words">
              {t(role === "super_admin" ? "roleSuperAdmin" : "roleAdmin")} · {user.email}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NotificationBell />
            <button type="button" onClick={() => changeLanguage(language === "bn" ? "en" : "bn")} className="px-4 py-2 bg-white border rounded-md hover:bg-gray-50">
              {language === "bn" ? "English" : "বাংলা"}
            </button>
            <Link to="/account/delete" className="px-4 py-2 bg-white border rounded-md hover:bg-gray-50">{t("deleteAccount")}</Link>
            <button type="button" onClick={logout} className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 flex items-center">
              <LogOut className="w-5 h-5 mr-2" aria-hidden="true" />
              {t("logout")}
            </button>
          </div>
        </div>

        <nav aria-label={t("adminPanel")} className="flex flex-wrap gap-2 mb-6">
          {links.map(([path, key, Icon]) => (
            <NavLink
              key={path}
              to={`/admin/${path}`}
              className={({ isActive }) =>
                `px-4 py-2 rounded-md transition flex items-center ${isActive ? "bg-blue-600 text-white" : "text-gray-600 bg-white hover:bg-gray-200"}`
              }
            >
              <Icon className="w-5 h-5 mr-2" aria-hidden="true" />
              {t(key)}
            </NavLink>
          ))}
        </nav>

        <main className="bg-white rounded-lg shadow-md p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
