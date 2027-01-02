import { useTranslation } from "../../hooks/useTranslation";

// Counts that matter for a deletion: { appointments: 2, ... }. Never any content.
const DeletionFacts = ({ title, facts, tone = "" }) => {
  const { t } = useTranslation();
  const list = Object.entries(facts || {}).filter(([, n]) => n > 0);
  if (!list.length) return null;
  return (
    <div className={`mt-3 ${tone}`}>
      <p className="font-medium">{title}</p>
      <ul className="list-disc ml-5">{list.map(([key, n]) => <li key={key}>{t(`fact_${key}`)}{key !== "last_super_admin" && `: ${n}`}</li>)}</ul>
    </div>
  );
};

export default DeletionFacts;
