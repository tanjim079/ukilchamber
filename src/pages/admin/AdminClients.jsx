import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getClients } from "../../services/adminService";
import { formatDate } from "../../utils/formatDate";
import AdminTable from "../../components/admin/AdminTable";
import SearchBox from "../../components/admin/SearchBox";

const AdminClients = () => {
  const { t } = useTranslation();
  const { search, pager, setSearch } = useListParams();

  return (
    <>
      <h2 className="text-xl font-bold mb-1">{t("clients")}</h2>
      <p className="text-gray-500">{t("clientsPrivacyNote")}</p>

      <div className="my-4">
        <SearchBox key={search} value={search} placeholder={t("searchByName")} onSearch={setSearch} />
      </div>

      <AdminTable
        name={["clients", search]}
        load={(page) => getClients({ search, ...page })}
        emptyText={t("nothingFound")}
        columns={[
          ["fullName", (c) => <span className="font-semibold">{`${c.first_name || ""} ${c.last_name || ""}`.trim() || t("nameMissing")}</span>],
          ["totalBookings", (c) => c.bookings],
          ["registered", (c) => <span className="whitespace-nowrap">{formatDate(c.created_at)}</span>],
        ]}
        {...pager}
      />
    </>
  );
};

export default AdminClients;
