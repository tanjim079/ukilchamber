import { StarIcon, ChatBubbleLeftRightIcon, CalendarIcon } from '@heroicons/react/24/solid';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../hooks/useTranslation';

const LawyerCard = ({ lawyer, onMessage }) => {

  const { t } = useTranslation();

  const id = lawyer?.id;

  // name from your lawyers table
  const name = `${lawyer?.first_name || ""} ${lawyer?.last_name || ""}`.trim() || "Lawyer";

  const specialization = lawyer?.specialization || "General";
  const experience = Number(lawyer?.experience);

  // Missing values stay missing: nothing here may be made up.
  const rating = Number(lawyer?.rating);
  const reviewCount = Number(lawyer?.review_count);
  const consultationFee = Number(lawyer?.consultation_fee);
  const hasTimes = Object.values(lawyer?.availability || {}).some((times) => times?.length > 0);

  const imageUrl = lawyer?.image_url || "https://via.placeholder.com/96";

  return (
    <div className="border rounded-lg p-4 bg-white shadow-sm hover:shadow-md transition">

      <div className="flex gap-4">
        <img
          src={imageUrl}
          alt={name}
          className="w-24 h-24 rounded-full object-cover"
        />

        <div className="flex-1">
          <div className="flex justify-between items-start">

            <div>
              <h3 className="text-lg font-semibold">{name}</h3>
              <p className="text-gray-600">{specialization}</p>
              <p className="text-sm text-gray-500">{experience > 0 ? `${experience} ${t("yearsExperience")}` : t("experienceNotAdded")}</p>
              <p className="text-sm text-gray-500">Bar: {lawyer?.bar_number || "N/A"}</p>
            </div>

            <div className="flex items-center">
              {rating > 0 ? (
                <>
                  <StarIcon className="h-5 w-5 text-yellow-400" />
                  <span className="ml-1 font-medium">{rating.toFixed(1)}</span>
                  {reviewCount > 0 && <span className="text-gray-500 text-sm ml-1">({reviewCount})</span>}
                </>
              ) : (
                <span className="text-gray-500 text-sm text-right">{t("noReviewsYet")}</span>
              )}
            </div>

          </div>

          <div className="mt-4 flex items-center gap-4">
            <span className="font-medium">{consultationFee > 0 ? `৳${consultationFee}` : t("feeNotAvailable")}</span>

            <span className={`text-sm flex items-center ${hasTimes ? "text-green-600" : "text-gray-500"}`}>
              <CalendarIcon className="h-4 w-4 mr-1" />
              {hasTimes ? "Available" : t("noAvailability")}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <Link
          to={`/lawyers/${id}`}
          className="flex-1 px-4 py-2 text-center bg-blue-600 text-white rounded-md"
        >
          View Profile
        </Link>

        <button
          type="button"
          onClick={onMessage}
          aria-label={`Message ${name}`}
          className="px-4 py-2 border rounded-md flex items-center justify-center"
        >
          <ChatBubbleLeftRightIcon className="h-5 w-5 text-gray-600" />
        </button>
      </div>

    </div>
  );
};

export default LawyerCard;
