import { CalendarIcon } from "@heroicons/react/24/solid";
import { Link } from "react-router-dom";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";
import { areaName } from "../../data/specializations";
import LawyerPicture from "./LawyerPicture";

// Missing values stay missing: nothing here may be made up.
const LawyerCard = ({ lawyer }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const name = `${lawyer.first_name || ""} ${lawyer.last_name || ""}`.trim() || t("nameMissing");
  const experience = Number(lawyer.experience);
  const fee = Number(lawyer.consultation_fee);
  const hasTimes = Object.values(lawyer.availability || {}).some((times) => times?.length > 0);

  return (
    <div className="border rounded-lg p-4 bg-white shadow-sm hover:shadow-md transition flex flex-col">
      <div className="flex gap-4 flex-1">
        <LawyerPicture lawyer={lawyer} className="w-16 h-16 sm:w-24 sm:h-24 text-2xl" />
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold break-words">{name}</h3>
          <p className="text-gray-600 break-words">{areaName(lawyer.specialization, language) || t("areaNotAdded")}</p>
          <p className="text-sm text-gray-500">{experience > 0 ? `${experience} ${t("yearsExperience")}` : t("experienceNotAdded")}</p>
          {lawyer.bar_number && <p className="text-sm text-gray-500 break-words">{t("barNumber")}: {lawyer.bar_number}</p>}
          <p className="text-gray-500 text-sm">{t("noReviewsYet")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium">{fee > 0 ? `৳${fee}` : t("feeNotAvailable")}</span>
            <span className={`text-sm flex items-center ${hasTimes ? "text-green-700" : "text-gray-500"}`}>
              <CalendarIcon className="h-4 w-4 mr-1" aria-hidden="true" />
              {t(hasTimes ? "hasHours" : "noAvailability")}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <Link to={`/lawyers/${lawyer.id}`} className="flex-1 px-4 py-2 text-center bg-blue-600 text-white rounded-md">{t("viewProfile")}</Link>
        <Link to={`/lawyers/${lawyer.id}/book`} className="flex-1 px-4 py-2 text-center border border-blue-600 text-blue-600 rounded-md hover:bg-blue-50">{t("bookConsultation")}</Link>
      </div>
    </div>
  );
};

export default LawyerCard;
