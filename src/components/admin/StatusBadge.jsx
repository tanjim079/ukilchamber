import { useTranslation } from "../../hooks/useTranslation";

const COLORS = {
  pending: "bg-yellow-100 text-yellow-700",
  approved: "bg-green-100 text-green-700",
  rejected: "bg-red-100 text-red-700",
  suspended: "bg-gray-200 text-gray-700",
};

const StatusBadge = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${COLORS[status] || "bg-gray-100"}`}>
      {t(`status_${status}`)}
    </span>
  );
};

export default StatusBadge;
