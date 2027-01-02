import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getLawyer } from "../services/supabaseApi";
import { useLanguage } from "../contexts/LanguageContext";
import { useTranslation } from "../hooks/useTranslation";
import { areaName } from "../data/specializations";
import { DAYS } from "../utils/availability";
import LawyerPicture from "../components/lawyers/LawyerPicture";
import StatusMessage from "../components/common/StatusMessage";

const TABS = ["about", "expertise", "availability"];

const LawyerProfile = () => {
  const { id } = useParams();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [tab, setTab] = useState("about");
  // The answer belongs to this id: a late one for another lawyer cannot end up on this page.
  const { data: lawyer, isPending, isError, isFetching, refetch } = useQuery({ queryKey: ["lawyer", id], queryFn: () => getLawyer(id), retry: false, networkMode: "always" });

  if (isPending || (isError && isFetching)) return <div className="text-center py-20 text-gray-500">{t("loadingText")}</div>;
  if (isError) return <StatusMessage className="text-center my-20" onRetry={refetch}>{t("loadFailed")}</StatusMessage>;
  if (!lawyer) return <StatusMessage className="text-center my-20">{t("lawyerNotFound")}</StatusMessage>;

  const experience = Number(lawyer.experience), fee = Number(lawyer.consultation_fee);
  const days = DAYS.filter((day) => lawyer.availability?.[day]?.length);

  return (
    <div className="container mx-auto sm:px-4 py-8">
      <div className="bg-white rounded-lg shadow p-6 mb-6 flex flex-col md:flex-row gap-6">
        <LawyerPicture lawyer={lawyer} className="w-32 h-32 text-4xl" />
        <div className="flex-1 min-w-0">
          <h1 className="text-3xl font-bold break-words">{`${lawyer.first_name || ""} ${lawyer.last_name || ""}`.trim() || t("nameMissing")}</h1>
          <p className="text-gray-600 break-words">{areaName(lawyer.specialization, language) || t("areaNotAdded")}</p>
          <p className="text-gray-500">{experience > 0 ? `${experience} ${t("yearsExperience")}` : t("experienceNotAdded")}</p>
          {lawyer.bar_number && <p className="text-gray-500 break-words">{t("barNumber")}: {lawyer.bar_number}</p>}
          <p className="text-gray-500 mt-2">{t("noReviewsYet")}</p>
          <p className="mt-2 font-semibold text-lg">{t("consultationFee")}: {fee > 0 ? `৳${fee}` : t("feeNotAvailable")}</p>
        </div>
        <div className="flex flex-col gap-3">
          <Link to={`/lawyers/${id}/book`} className="bg-blue-600 text-white px-6 py-3 rounded-md text-center hover:bg-blue-700 transition">{t("bookConsultation")}</Link>
          {/* The chat belongs to a booking, so there is no message button here. */}
          <p className="text-sm text-gray-500 max-w-xs">{t("chatAfterBooking")}</p>
        </div>
      </div>
      <p className="text-sm text-gray-600 mb-6">{t("verifiedExpertsDesc")}</p>

      <div className="bg-white rounded-lg shadow">
        <div className="flex border-b">
          {TABS.map((name) => (
            <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)} className={`px-2 sm:px-6 py-3 ${tab === name ? "border-b-2 border-blue-600 text-blue-600" : "text-gray-600"}`}>{t(`tab_${name}`)}</button>
          ))}
        </div>
        <div className="p-6">
          <h2 className="text-xl font-semibold mb-2">{t(`tab_${tab}`)}</h2>
          {tab === "about" && <p className="text-gray-600 whitespace-pre-wrap break-words">{lawyer.about || t("aboutMissing")}</p>}
          {tab === "expertise" && (lawyer.expertise?.length
            ? <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">{lawyer.expertise.map((e, i) => <li key={i} className="bg-gray-100 px-3 py-2 rounded break-words">{e}</li>)}</ul>
            : <p>{t("expertiseMissing")}</p>)}
          {tab === "availability" && (days.length === 0 ? <p>{t("noAvailability")}</p> : (
            <>
              <p className="text-sm text-gray-600 mb-2">{t("hoursNote")}</p>
              {days.map((day) => (
                <div key={day} className="border-b py-3">
                  <p className="font-semibold">{t(day)}</p>
                  <div className="flex flex-wrap gap-2 mt-1">{lawyer.availability[day].map((time) => <span key={time} className="bg-green-100 text-green-800 px-3 py-1 rounded">{time}</span>)}</div>
                </div>
              ))}
            </>
          ))}
        </div>
      </div>
    </div>
  );
};

export default LawyerProfile;
