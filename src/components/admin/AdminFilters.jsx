import { useTranslation } from "../../hooks/useTranslation";
import SearchBox from "./SearchBox";

// Search, status and dates of an admin list. params: what useListParams gives; children: more filters
const AdminFilters = ({ params, options, value, label, children }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-end gap-3 my-4">
      <SearchBox key={params.search} value={params.search} placeholder={t("searchBookings")} onSearch={params.setSearch} />
      <select aria-label={t("status")} value={value} onChange={(e) => params.setStatus(e.target.value)} className="border rounded-md px-3 py-2 w-full sm:w-auto">
        {options.map((o) => <option key={o} value={o}>{o ? label(o) : t("allStatuses")}</option>)}
      </select>
      {children}
      {["from", "to"].map((key) => (
        <label key={key} className="text-sm text-gray-700 flex-1 sm:flex-none">
          {t(`${key}Date`)}
          <input type="date" value={params.get(key)} onChange={(e) => params.setFilter(key, e.target.value)} className="block border rounded-md px-3 py-1.5 w-full" />
        </label>
      ))}
    </div>
  );
};

export default AdminFilters;
