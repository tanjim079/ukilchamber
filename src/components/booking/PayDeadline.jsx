import { Clock } from "lucide-react";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";
import { payTimeLeft } from "../../utils/bookingState";
import { formatLeft } from "../../utils/chatState";
import { formatDate } from "../../utils/formatDate";

// How long an unpaid booking still lives, by the server's clock. Says so in words.
const PayDeadline = ({ row, readAt, now }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const left = payTimeLeft(row, readAt, now);
  if (left === null) return null;
  if (left <= 0) return <p className="text-sm text-gray-700">{t("holdOver")}</p>;
  return (
    <p className={`flex items-start gap-2 text-sm ${left < 30 * 60_000 ? "text-red-700 font-semibold" : "text-gray-700"}`}>
      <Clock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <span>{t("payWithin")}: {formatLeft(left, language)} ({t("paymentDeadline")}: {formatDate(row.payment_deadline_at, true)})</span>
    </p>
  );
};

export default PayDeadline;
