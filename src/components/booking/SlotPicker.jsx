import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "../../hooks/useTranslation";
import { getTakenSlots } from "../../services/bookingService";
import { dayName, dhakaNow, isPastSlot, isRealDate, slotMinutes } from "../../utils/bookingTime";
import StatusMessage from "../common/StatusMessage";

// A date and the times a lawyer offers on it. Which of them are free comes from the
// database, without saying who took the others.
// value: { date, time }; onChange gets the same. onPick left out: times are only shown.
const SlotPicker = ({ id = "booking-date", lawyerId, availability, value, onChange, disabled = false, preview = false }) => {
  const { t } = useTranslation();
  const { date, time } = value;
  const today = dhakaNow().date;
  const dateIsValid = isRealDate(date) && date >= today;
  const offered = ((dateIsValid && availability?.[dayName(date)]) || []).slice().sort((a, b) => slotMinutes(a) - slotMinutes(b));

  const { data: taken, isError, isFetching, refetch } = useQuery({
    queryKey: ["slots", lawyerId, date],
    queryFn: () => getTakenSlots(lawyerId, date),
    enabled: dateIsValid,
    staleTime: 0,
    gcTime: 0, // an old answer must not look like a free slot
    retry: false,
    networkMode: "always",
  });
  const unknown = taken === undefined || isFetching;

  return (
    <div>
      <label htmlFor={id} className="font-semibold">{t("selectDate")}</label>
      <input
        id={id}
        value={date}
        disabled={disabled}
        type="date"
        min={today}
        className="border p-2 rounded w-full mt-2"
        onChange={(e) => onChange({ date: e.target.value, time: "" })}
      />
      <p className="text-sm text-gray-500 mt-1">{t("dhakaTimeNote")}</p>

      {isRealDate(date) && !dateIsValid && <StatusMessage className="mt-4">{t("bookingPast")}</StatusMessage>}
      {dateIsValid && isError && !isFetching && (
        <StatusMessage className="mt-6" onRetry={refetch}>{t("slotsLoadFailed")}</StatusMessage>
      )}

      {dateIsValid && !(isError && !isFetching) && (
        <fieldset className="mt-6">
          <legend className="font-bold mb-2">{t("availableTime")}</legend>
          <div className="flex flex-wrap gap-2">
            {offered.length === 0 && <p className="text-gray-500">{t("noTimesThisDay")}</p>}
            {offered.map((slot) => {
              const booked = !unknown && taken.includes(slotMinutes(slot));
              const passed = isPastSlot(date, slot);
              const off = booked || passed || unknown || disabled || preview;
              const selected = time === slot;
              return (
                <button
                  key={slot}
                  type="button"
                  disabled={off}
                  aria-pressed={preview ? undefined : selected}
                  onClick={() => onChange({ date, time: slot })}
                  className={`px-4 py-2 rounded border ${selected ? "bg-green-600 text-white"
                    : booked || passed || (off && !preview) ? "bg-gray-300 text-gray-600 cursor-not-allowed" : "bg-blue-100"}`}
                >
                  {slot} {booked && `(${t("slotBooked")})`} {passed && !booked && `(${t("slotPassed")})`}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </div>
  );
};

export default SlotPicker;
