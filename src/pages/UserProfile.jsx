import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../services/supabaseClient";
import { useAuth } from "../contexts/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import BookingList from "../components/booking/BookingList";
import PaymentReturn from "../components/booking/PaymentReturn";
import StatusMessage from "../components/common/StatusMessage";

const Profile = () => {
  const { t } = useTranslation();
  const { user } = useAuth();

  const { data: client, isError, refetch } = useQuery({
    queryKey: ["client", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("clients").select("first_name,last_name,phone,location,city,postcode").eq("id", user.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 0,
    retry: false,
    networkMode: "always",
  });

  const fullName = client ? `${client.first_name || ""} ${client.last_name || ""}`.trim() : "";

  return (
    <div className="max-w-6xl mx-auto py-6 sm:p-6">
      <PaymentReturn />

      {/* HEADER */}
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 h-32 rounded-lg relative mb-12">
        <div className="absolute -bottom-10 left-6 w-24 h-24 bg-white rounded-full flex items-center justify-center text-3xl font-bold shadow" aria-hidden="true">
          {(fullName || user.email || "U").charAt(0).toUpperCase()}
        </div>
      </div>

      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <h1 className="text-3xl font-bold min-w-0 break-words">{fullName || t("profile")}</h1>
        <div className="flex flex-wrap gap-3">
          <Link to="/notifications" className="border border-blue-600 text-blue-700 px-4 py-2 rounded-md hover:bg-blue-50">{t("notifications")}</Link>
          <Link to="/my-payments" className="border border-blue-600 text-blue-700 px-4 py-2 rounded-md hover:bg-blue-50">{t("myPayments")}</Link>
          <Link to="/client-messages" className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700">{t("myMessages")}</Link>
        </div>
      </div>

      <div className="grid gap-8">
        {/* PERSONAL INFO */}
        <section className="min-w-0 break-words bg-white shadow rounded-lg p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-4 flex flex-wrap justify-between gap-2">
            {t("personalInformation")}
            <Link to="/edit-profile" className="text-blue-600 text-sm hover:underline">{t("editProfile")}</Link>
          </h2>
          {isError && <StatusMessage className="mb-4" onRetry={refetch}>{t("loadFailed")}</StatusMessage>}
          <p className="mb-2"><b>{t("email")}:</b> {user.email}</p>
          {client && (
            <>
              <p className="mb-2"><b>{t("fullName")}:</b> {fullName || t("notAdded")}</p>
              <p className="mb-2"><b>{t("phoneNumber")}:</b> {client.phone || t("notAdded")}</p>
              <p className="mb-2"><b>{t("locationLabel")}:</b> {[client.location, client.city, client.postcode].filter(Boolean).join(", ") || t("notAdded")}</p>
            </>
          )}
        </section>

        {/* CONSULTATIONS */}
        <section className="min-w-0 bg-white shadow rounded-lg p-4 sm:p-6">
          <h2 className="text-xl font-bold mb-4">{t("myConsultations")}</h2>
          <BookingList side="Client" />
        </section>
        <Link to="/account/delete" className="text-red-700 underline justify-self-start">{t("deleteAccount")}</Link>
      </div>
    </div>
  );
};

export default Profile;
