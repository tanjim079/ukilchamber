import { useConsultations } from "../../hooks/useConsultations";
import { useTranslation } from "../../hooks/useTranslation";
import StatusMessage from "../common/StatusMessage";

// Names only: email, phone number and location of a client are private.
const ClientList = () => {
  const { t } = useTranslation();
  const { consultations, loading, failed, reload } = useConsultations();

  if (loading) return <div className="p-6">{t("loadingText")}</div>;
  if (failed) return <StatusMessage onRetry={reload}>{t("loadFailed")}</StatusMessage>;

  const clients = new Map();
  for (const c of consultations) {
    if (!c.booking_id) continue;
    const client = clients.get(c.client_id) || { name: c.other_name, bookings: 0 };
    client.bookings += 1;
    clients.set(c.client_id, client);
  }

  return (
    <div>
      <h2 className="text-xl font-bold mb-4">{t("myClients")}</h2>

      {clients.size === 0 && <p className="text-gray-500">{t("noClientsYet")}</p>}

      {clients.size > 0 && (
        <div className="bg-white rounded-xl shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-100 text-gray-600">
              <tr>
                <th className="p-4 text-left">{t("fullName")}</th>
                <th className="p-4 text-left">{t("totalConsultations")}</th>
              </tr>
            </thead>
            <tbody>
              {[...clients].map(([id, client]) => (
                <tr key={id} className="border-t hover:bg-gray-50">
                  <td className="p-4 font-semibold">{client.name || t("roleClient")}</td>
                  <td className="p-4">{client.bookings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ClientList;
