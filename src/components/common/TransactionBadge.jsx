import { useTranslation } from "../../hooks/useTranslation";
import { TRANSACTION_COLOR } from "../../utils/money";

const TransactionBadge = ({ state }) => {
  const { t } = useTranslation();
  return <span className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${TRANSACTION_COLOR[state] || "bg-gray-200 text-gray-700"}`}>{t(`txn_${state}`)}</span>;
};

export default TransactionBadge;
