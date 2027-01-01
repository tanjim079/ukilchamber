import { useEffect, useState } from "react";
import { supabase } from "../../services/supabaseClient";
import { getConsultations } from "../../services/consultationService";
import { useTranslation } from "../../hooks/useTranslation";
import StatusMessage from "../common/StatusMessage";

const Payments = () => {

  const { t } = useTranslation();

  const [payments, setPayments] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    loadPayments();
  }, []);

  //////////////////////////////////////////////////////
  // LOAD PAYMENTS
  //////////////////////////////////////////////////////
  const loadPayments = async () => {

    setLoading(true);
    setLoadError(false);

    const { data: userData } = await supabase.auth.getUser();
    const user = userData?.user;

    if (!user) {
      setLoadError(true);
      setLoading(false);
      return;
    }

    // my_consultations gives the client's name instead of an email address, and the fee
    // that was agreed. Old bookings have no such fee, and today's price is not it.
    try {
      const rows = await getConsultations();
      const list = rows.filter(r => r.lawyer_id === user.id && r.payment_status === "paid").reverse();
      setPayments(list);
      setTotal(list.reduce((sum, p) => sum + Number(p.fee_amount || 0), 0));
    } catch (err) {
      // Showing 0 BDT after a failed request would be wrong.
      console.error(err);
      setLoadError(true);
    }

    setLoading(false);
  };

  if (loading) {
    return <div className="p-6">Loading payments...</div>;
  }

  if (loadError) {
    return (
      <div className="p-6">
        <StatusMessage onRetry={loadPayments}>{t("loadFailed")}</StatusMessage>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow border">

      <h2 className="text-2xl font-bold mb-4">
        💰 Payment History
      </h2>

      {/* TOTAL */}
      <div className="bg-green-100 p-4 rounded mb-6">
        <h3 className="text-green-700 font-semibold text-lg">
          Total Earnings: {total} BDT
        </h3>
        {payments.some(p => !p.fee_amount) && <p className="text-sm text-green-800 mt-1">{t("amountMissingNote")}</p>}
      </div>

      {payments.length === 0 ? (
        <p className="text-gray-500">No payments yet</p>
      ) : (

        <div className="overflow-x-auto">
        <table className="w-full border text-sm">

          <thead className="bg-gray-100">
            <tr>
              <th className="border p-2">Client</th>
              <th className="border p-2">Date</th>
              <th className="border p-2">Time</th>
              <th className="border p-2">Amount</th>
              <th className="border p-2">Status</th>
            </tr>
          </thead>

          <tbody>

            {payments.map(p => (

              <tr key={p.booking_id}>

                <td className="border p-2">
                  {p.other_name || t("roleClient")}
                </td>

                <td className="border p-2 whitespace-nowrap">
                  {p.booking_date}
                </td>

                <td className="border p-2 whitespace-nowrap">
                  {p.booking_time}
                </td>

                <td className="border p-2 text-green-600 font-semibold">
                  {p.fee_amount ? `${p.fee_amount} BDT` : t("amountNotRecorded")}
                </td>

                <td className="border p-2">
                  <span className="bg-green-100 text-green-700 px-2 py-1 rounded text-xs">
                    Paid
                  </span>
                </td>

              </tr>

            ))}

          </tbody>

        </table>
        </div>

      )}

    </div>
  );
};

export default Payments;
