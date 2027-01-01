import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "../../hooks/useTranslation";
import { getBooking } from "../../services/bookingService";
import { returnMessage } from "../../utils/paymentReturn";
import StatusMessage from "../common/StatusMessage";

const EVERY = 5_000, FOR = 60_000;

const PaymentReturn = () => {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // Read once, then taken out of the address: a refresh does not tell the same story again.
  const [back, setBack] = useState(null);
  const result = params.get("payment"), id = params.get("booking_id");

  useEffect(() => {
    if (!result) return;
    setBack({ result, id, since: Date.now() });
    navigate("/profile", { replace: true });
  }, [result, id, navigate]);

  const settled = (b) => ["verified", "refund_pending", "partly_refunded", "refunded"].includes(b?.payment_state);
  const { data: booking, isError } = useQuery({
    queryKey: ["bookings", "return", back?.id],
    queryFn: () => getBooking(back.id),
    enabled: !!back?.id,
    staleTime: 0,
    retry: false,
    networkMode: "always",
    refetchInterval: (query) => (["success", "pending", "review"].includes(back?.result) && !settled(query.state.data) && Date.now() - back.since < FOR ? EVERY : false),
  });
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!back) return;
    const timer = setTimeout(() => setLate(true), FOR);
    return () => clearTimeout(timer);
  }, [back]);

  if (!back) return null;
  const { type, key } = returnMessage(back.result, isError ? null : booking, !!back.id && !late && !isError);
  return (
    <StatusMessage type={type} className="mb-6">
      {booking?.ref && <b>{t("bookingRef")} {booking.ref}: </b>}{t(key)}
    </StatusMessage>
  );
};

export default PaymentReturn;
