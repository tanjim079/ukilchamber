import { useTranslation } from "../../hooks/useTranslation";
import { MODES } from "../../utils/money";

// Which gateway mode a list shows; kept in the address as "mode". extra: further choices
const ModeFilter = ({ params, extra = [] }) => {
  const { t } = useTranslation();
  return (
    <select aria-label={t("gatewayMode")} value={params.get("mode")} onChange={(e) => params.setFilter("mode", e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
      <option value="">{t("allModes")}</option>
      {[...MODES, ...extra].map((m) => <option key={m} value={m}>{t(`env_${m}`)}</option>)}
    </select>
  );
};

export default ModeFilter;
