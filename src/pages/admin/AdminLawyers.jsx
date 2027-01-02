import { Link } from "react-router-dom";
import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { useAreaName } from "../../hooks/useAreaName";
import { getLawyers } from "../../services/adminService";
import { formatDate } from "../../utils/formatDate";
import AdminTable from "../../components/admin/AdminTable";
import SearchBox from "../../components/admin/SearchBox";
import StatusBadge from "../../components/admin/StatusBadge";

const STATUSES = ["pending", "approved", "rejected", "suspended"];

// queue: only complete profiles that wait for a decision, oldest first
const AdminLawyers = ({ queue = false }) => {
  const { t } = useTranslation();
  const areaName = useAreaName();
  const { search, status, pager, setSearch, setStatus } = useListParams();
  const filter = queue || !STATUSES.includes(status) ? "" : status;

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t(queue ? "lawyerVerifications" : "lawyers")}</h2>
      {queue && <p className="text-gray-500 mb-2">{t("queueText")}</p>}

      <div className="flex flex-wrap gap-3 my-4">
        <SearchBox key={search} value={search} placeholder={t("searchLawyers")} onSearch={setSearch} />
        {!queue && (
          <select aria-label={t("status")} value={filter} onChange={(e) => setStatus(e.target.value)} className="border rounded-md px-3 py-2">
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((s) => <option key={s} value={s}>{t(`status_${s}`)}</option>)}
          </select>
        )}
      </div>

      <AdminTable
        name={["lawyers", queue, filter, search]}
        load={(page) => getLawyers({ status: filter, search, ready: queue, ...page })}
        emptyText={t(queue && !search ? "queueEmpty" : "nothingFound")}
        columns={[
          ["fullName", (l) => (
            <Link to={`/admin/lawyers/${l.id}`} className="font-semibold text-blue-600 hover:underline">
              {`${l.first_name || ""} ${l.last_name || ""}`.trim() || t("nameMissing")}
            </Link>
          )],
          ["email", (l) => l.email],
          ["specialization", (l) => areaName(l.specialization) || "–"],
          ["barNumber", (l) => l.bar_number || "–"],
          ["status", (l) => (
            <>
              <StatusBadge status={l.approval_status} />
              {l.missing.length > 0 && <span className="block mt-1 text-xs text-gray-500">{t("profileIncomplete")}</span>}
            </>
          )],
          ["registered", (l) => <span className="whitespace-nowrap">{formatDate(l.created_at)}</span>],
        ]}
        {...pager}
      />
    </>
  );
};

export default AdminLawyers;
