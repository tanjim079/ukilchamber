import { useListParams } from "../../hooks/useListParams";
import { useTranslation } from "../../hooks/useTranslation";
import { getActivity } from "../../services/adminService";
import { formatDate } from "../../utils/formatDate";
import AdminTable from "../../components/admin/AdminTable";
import { actionText } from "../../utils/adminActions";

const AdminActivity = () => {
  const { t } = useTranslation();
  const { pager } = useListParams();

  return (
    <>
      <h2 className="text-xl font-bold mb-4">{t("activityLog")}</h2>
      <AdminTable
        name={["activity"]}
        load={getActivity}
        emptyText={t("noActivity")}
        columns={[
          ["time", (a) => <span className="whitespace-nowrap">{formatDate(a.created_at, true)}</span>],
          ["doneBy", (a) => a.actor || "–"],
          ["action", (a) => actionText(a.action, t)],
          ["concerns", (a) => a.target || "–"],
          ["reasonLabel", (a) => <span className="break-words">{a.reason || "–"}</span>],
        ]}
        {...pager}
      />
    </>
  );
};

export default AdminActivity;
