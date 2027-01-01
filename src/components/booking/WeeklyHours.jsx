import { useState } from "react";
import { useTranslation } from "../../hooks/useTranslation";
import { slotMinutes } from "../../utils/bookingTime";
import { DAYS, USUAL_TIMES, toSlot } from "../../utils/availability";

// The times of each weekday: the usual ones as buttons, others through the time field.
const WeeklyHours = ({ availability, onChange }) => {
  const { t } = useTranslation();
  const [extra, setExtra] = useState({});

  const toggle = (day, time) => {
    const slots = availability[day] || [];
    const same = (s) => slotMinutes(s) === slotMinutes(time);
    onChange({ ...availability, [day]: slots.some(same) ? slots.filter((s) => !same(s)) : [...slots, time] });
  };
  const add = (day) => {
    const slot = toSlot(extra[day]);
    if (slot && !(availability[day] || []).some((s) => slotMinutes(s) === slotMinutes(slot))) toggle(day, slot);
    setExtra({ ...extra, [day]: "" });
  };

  return DAYS.map((day) => {
    const chosen = (availability[day] || []).map(slotMinutes);
    const times = [...new Map([...USUAL_TIMES, ...(availability[day] || [])].map((s) => [slotMinutes(s) ?? s, s])).values()]
      .sort((a, b) => slotMinutes(a) - slotMinutes(b));
    return (
      <fieldset key={day} className="mt-4">
        <legend className="font-bold mb-2">{t(day)}</legend>
        <div className="flex flex-wrap gap-2 items-center">
          {times.map((time) => {
            const active = chosen.includes(slotMinutes(time));
            return (
              <button key={time} type="button" aria-pressed={active} onClick={() => toggle(day, time)}
                className={`px-3 py-1 rounded border ${active ? "bg-green-700 text-white" : "bg-gray-200"}`}>
                {time}
              </button>
            );
          })}
          <span className="inline-flex gap-1">
            <input type="time" aria-label={`${t(day)}: ${t("otherTime")}`} value={extra[day] || ""} onChange={(e) => setExtra({ ...extra, [day]: e.target.value })} className="border rounded px-2 py-1" />
            <button type="button" disabled={!extra[day]} onClick={() => add(day)} className="px-3 py-1 rounded border disabled:opacity-50">{t("addTime")}</button>
          </span>
        </div>
      </fieldset>
    );
  });
};

export default WeeklyHours;
