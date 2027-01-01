import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import BookingList from "../components/booking/BookingList";
import NotificationBell from "../components/notifications/NotificationBell";
import DocumentList from "../components/dashboard/DocumentList";
import ClientList from "../components/dashboard/ClientList";
import DashboardStats from "../components/dashboard/DashboardStats";
import ConsultationChats from "../components/chat/ConsultationChats";
import LawyerStatus from "../components/dashboard/LawyerStatus";
import Payments from "../components/dashboard/Payment"; // ✅ FIX PATH IF NEEDED

import {
  Calendar,
  FileText,
  Users,
  Briefcase,
  MessageCircle,
  Menu,
  PanelBottom,
  User,
  ClipboardList,
  DollarSign, // ✅ NEW ICON
  LogOut
} from 'lucide-react';

import { Link, useLocation } from "react-router-dom";
import { AiOutlineHome } from "react-icons/ai";
import { useTranslation } from "../hooks/useTranslation";
import { useAuth } from "../contexts/AuthContext";
import { useUnreadChats } from "../hooks/useChats";
import { getBookingCounts } from "../services/bookingService";
import logo from '../assets/logo-dark.png';

const Dashboard = () => {

  const { t } = useTranslation();
  const { user, account, logout } = useAuth();
  const unreadChats = useUnreadChats();
  const location = useLocation();

  const [activeView,setActiveView] = useState(location.state?.view || "overview");
  const [isMenuOpen,setIsMenuOpen] = useState(false);

  // A lawyer who waits for a new review keeps the consultations from before.
  const counts = useQuery({
    queryKey: ["bookings", user.id, "counts"],
    queryFn: getBookingCounts,
    enabled: account.status === "pending",
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });
  const hasBookings = account.status === "pending" && counts.data?.all > 0;

  /* ---------------- NAVIGATION ---------------- */

  const navigationItems = [
    { view:"overview", label:t("overview"), icon:Briefcase },
    { view:"consultations", label:t("consultations"), icon:Calendar },
    { view:"documents", label:t("documents"), icon:FileText },
    { view:"clients", label:t("clients"), icon:Users },
    { view:"messages", label:t("messages") + (unreadChats ? ` (${unreadChats})` : ""), icon:MessageCircle },

    { view:"payments", label:t("payments"), icon:DollarSign }
  ];

  /* ---------------- CONTENT SWITCH ---------------- */

  const renderContent = () => {

    switch(activeView){

      case "overview":
        return <DashboardStats />

      case "consultations":
        return <BookingList side="Lawyer" />

      case "documents":
        return <DocumentList />

      case "clients":
        return <ClientList />

      case "messages":
        return <ConsultationChats />

      case "payments":
        return <Payments/>

      default:
        return <DashboardStats />

    }
  }

  const lawyerName = `${account.first_name || ""} ${account.last_name || ""}`

  return (

<div className="min-h-screen bg-gray-100 lg:px-20">

{/* TOP BAR */}

<div className="flex justify-between items-center p-4 md:px-4">

<Link to="/">
<button className="flex items-center gap-2 text-blue-600 hover:text-blue-500 font-medium bg-gray-100 px-3 py-2 rounded-lg shadow hover:bg-gray-200 transition">
<AiOutlineHome className="text-xl"/>
<span className="hidden sm:inline">{t('home')}</span>
</button>
</Link>

<div className="flex items-center gap-3">
<NotificationBell />
<Link to="/">
<img src={logo} className="h-16 md:h-24" alt="Logo"/>
</Link>
</div>

</div>

<div className="container mx-auto px-4 py-4 md:py-8">

{/* HEADER */}

<div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-6">

<div>

<h1 className="text-2xl md:text-3xl font-bold text-gray-800">
{t("lawyerDashboard")}
</h1>

<p className="text-gray-500 mt-1">
{t("welcome")}{lawyerName.trim() && `, ${lawyerName}`}
</p>

</div>

{/* RIGHT BUTTONS */}

<div className="flex flex-wrap gap-2 sm:gap-4 w-full lg:w-auto">

{(account.status === "approved" || hasBookings) && <Link to="/lawyer/bookings">
<button className="flex-1 sm:flex-none px-3 md:px-4 py-2 bg-purple-600 text-white rounded-md hover:bg-purple-700 transition flex items-center justify-center">
<ClipboardList className="w-5 h-5 mr-2"/>
{t("bookingsAndConsultations")}
</button>
</Link>}

<Link to="/lawyer/edit-profile">
<button className="flex-1 sm:flex-none px-3 md:px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition flex items-center justify-center">
<User className="w-5 h-5 mr-2"/>
{t("editProfile")}
</button>
</Link>

<Link to="https://saas.ukilchamber.com/" target="_blank">
<button className="flex-1 sm:flex-none px-3 md:px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition flex items-center justify-center">
<PanelBottom className="w-5 h-5 mr-2"/>
{t("saasPanel")}
</button>
</Link>

<button onClick={logout} className="flex-1 sm:flex-none px-3 md:px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition flex items-center justify-center">
<LogOut className="w-5 h-5 mr-2"/>
{t("logout")}
</button>

</div>

</div>

<LawyerStatus />

{/* MOBILE MENU */}

<div className="md:hidden mb-4">

<button
onClick={()=>setIsMenuOpen(!isMenuOpen)}
className="w-full px-4 py-2 bg-white rounded-md shadow-md flex items-center justify-between"
>

<span className="font-medium">
{navigationItems.find(item => item.view === activeView)?.label}
</span>

<Menu className="w-5 h-5"/>

</button>

</div>

{/* NAVIGATION */}

<div className={`mb-6 ${isMenuOpen ? 'block':'hidden md:block'}`}>

<div className="flex flex-col md:flex-row md:flex-wrap gap-2 md:gap-4">

{navigationItems.map(({view,label,icon:Icon})=>(
<button
key={view}
className={`px-4 py-2 rounded-md transition flex items-center justify-center md:justify-start
${activeView === view ? "bg-blue-600 text-white":"text-gray-600 hover:bg-gray-200"}`}
onClick={()=>{
setActiveView(view)
setIsMenuOpen(false)
}}
>

<Icon className="w-5 h-5 mr-2"/>
{label}

</button>
))}

</div>

</div>

{/* CONTENT */}

<div className="bg-white rounded-lg shadow-md p-4 md:p-6 overflow-x-auto">
{renderContent()}
</div>

</div>

</div>

  )
}

export default Dashboard
