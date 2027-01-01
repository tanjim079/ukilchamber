import { useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { useTranslation } from "../../hooks/useTranslation";
import { startPayment } from "../../services/bookingService";
import { supabase } from "../../services/supabaseClient";
import { refusalKey } from "../../utils/bookingState";
import ConfirmDialog from "../common/ConfirmDialog";

// name of the column: label, kind of keyboard, what the browser may fill in
const FIELDS = {
  first_name: ["firstName", "text", "given-name"],
  last_name: ["lastName", "text", "family-name"],
  phone: ["phoneNumber", "tel", "tel"],
  location: ["locationLabel", "text", "street-address"],
  city: ["cityLabel", "text", "address-level2"],
  postcode: ["postcodeLabel", "text", "postal-code"],
};

// The payment page needs a few details of the payer. This asks for the missing ones, saves
// them in the profile and goes on to the payment. Nothing is made up in their place.
const PayerDetails = ({ bookingId, missing, onClose }) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const fields = Object.keys(FIELDS).filter((name) => missing.includes(name));
  const [form, setForm] = useState({});

  const save = async () => {
    const values = Object.fromEntries(fields.map((name) => [name, (form[name] || "").trim()]));
    if (Object.values(values).some((v) => !v)) throw new Error("customer_incomplete");
    const { data, error } = await supabase.from("clients").update(values).eq("id", user.id).select("id");
    if (error) throw error;
    if (data.length === 0) throw new Error("not saved"); // an update that matches no row is not an error
    window.location.href = await startPayment(bookingId);
  };

  return (
    <ConfirmDialog
      title={t("payerTitle")}
      text={t("payerText")}
      confirmLabel={t("payerContinue")}
      onConfirm={save}
      onClose={onClose}
      errorText={(err) => t(err.missing?.length ? "customerIncomplete" : refusalKey(err, "paymentPageFailed"))}
    >
      {fields.map((name) => {
        const [label, type, autoComplete] = FIELDS[name];
        return (
          <label key={name} className="block mb-4 text-sm font-medium text-gray-700">
            {t(label)}
            <input type={type} required maxLength={100} autoComplete={autoComplete} value={form[name] || ""}
              onChange={(e) => setForm({ ...form, [name]: e.target.value })} className="block w-full border border-gray-300 rounded p-2 mt-1 text-base" />
          </label>
        );
      })}
    </ConfirmDialog>
  );
};

export default PayerDetails;
