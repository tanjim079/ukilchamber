import { useState } from "react";
import { MagnifyingGlassIcon, AdjustmentsHorizontalIcon } from "@heroicons/react/24/outline";
import { useLanguage } from "../../contexts/LanguageContext";
import { useTranslation } from "../../hooks/useTranslation";
import { SPECIALIZATIONS } from "../../data/specializations";
import { EXPERIENCE, FEES } from "../../utils/filterLawyers";

// filters: what the address says now. Only things a lawyer's profile really has can be filtered:
// there are no ratings yet, and a profile has no place.
const LawyerSearch = ({ filters, onSearch }) => {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const [draft, setDraft] = useState(filters);
  const [open, setOpen] = useState(!!(filters.area || filters.experience || filters.fee));
  const range = (key) => key.replace("-plus", "+").replace("-", "–").replace(/\d/g, (d) => (language === "bn" ? "০১২৩৪৫৬৭৮৯"[d] : d));

  const select = (name, first, options) => (
    <select aria-label={first} value={draft[name]} onChange={(e) => setDraft({ ...draft, [name]: e.target.value })} className="px-3 py-2 border rounded-md focus:ring-2 focus:ring-blue-500 outline-none w-full">
      <option value="">{first}</option>
      {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  );

  return (
    <form role="search" onSubmit={(e) => { e.preventDefault(); onSearch(draft); }} className="w-full max-w-4xl mx-auto mb-4">
      <div className="flex gap-2">
        <div className="flex-1 min-w-0 relative">
          <input
            type="search"
            placeholder={t("searchForLawyer")}
            aria-label={t("searchForLawyer")}
            className="w-full pl-4 pr-11 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            value={draft.search}
            onChange={(e) => setDraft({ ...draft, search: e.target.value })}
          />
          <button type="submit" aria-label={t("search")} className="absolute right-0 top-0 h-full px-3 text-gray-500 hover:text-blue-600">
            <MagnifyingGlassIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <button type="button" aria-expanded={open} className="px-4 py-2 border rounded-lg hover:bg-gray-50 flex items-center gap-2 text-gray-700" onClick={() => setOpen(!open)}>
          <AdjustmentsHorizontalIcon className="h-5 w-5" aria-hidden="true" />
          {t("filters")}
        </button>
      </div>

      {open && (
        <div className="mt-4 p-4 border rounded-lg bg-white shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {select("area", t("allSpecializations"), SPECIALIZATIONS.map((s) => [s.id, language === "bn" ? s.bn : s.en]))}
            {select("experience", t("allExperience"), Object.keys(EXPERIENCE).map((key) => [key, `${range(key)} ${t("yearsShort")}`]))}
            {select("fee", t("allFees"), Object.keys(FEES).map((key) => [key, `৳${range(key)}`]))}
          </div>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="px-4 py-2 text-gray-600 hover:bg-gray-50 rounded-md" onClick={() => { const none = { search: "", area: "", experience: "", fee: "" }; setDraft(none); onSearch(none); }}>
              {t("clearFilters")}
            </button>
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition duration-150">
              {t("applyFilters")}
            </button>
          </div>
        </div>
      )}
    </form>
  );
};

export default LawyerSearch;
