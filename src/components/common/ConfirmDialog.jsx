import { useEffect, useRef, useState } from "react";
import { useTranslation } from "../../hooks/useTranslation";
import StatusMessage from "./StatusMessage";

// Asks before something that cannot simply be undone. The native dialog element keeps
// the keyboard inside, closes on Escape and returns focus afterwards.
// askReason: show a text field and refuse an empty one; "optional" allows it to stay empty
// children: more fields of the form
// onConfirm(reason): may reject; the dialog then stays open and shows errorText(error)
const ConfirmDialog = ({ title, text, confirmLabel, danger = false, askReason = false, onConfirm, onClose, errorText, children }) => {
  const { t } = useTranslation();
  const ref = useRef(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (askReason === true && !reason.trim()) return setProblem(t("reasonNeeded"));
    setBusy(true);
    setProblem(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      console.error(err);
      setProblem(errorText ? errorText(err) : t("saveFailed"));
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      className="rounded-lg shadow-xl p-6 w-[calc(100%-2rem)] max-w-md max-h-[90vh] overflow-y-auto backdrop:bg-black/50"
    >
      <form onSubmit={handleSubmit}>
        <h2 id="confirm-title" className="text-xl font-bold mb-2">{title}</h2>
        <p className="text-gray-600 mb-4">{text}</p>
        {children}
        {askReason && (
          <div className="mb-4">
            <label htmlFor="confirm-reason" className="block text-sm font-medium text-gray-700 mb-1">{t(askReason === true ? "reasonLabel" : "optionalReason")}</label>
            <textarea
              id="confirm-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              disabled={busy}
              className="w-full border border-gray-300 p-2 rounded h-28"
            />
          </div>
        )}
        {problem && <StatusMessage className="mb-4">{problem}</StatusMessage>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2 border rounded-md hover:bg-gray-100 disabled:opacity-50">
            {t("close")}
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`px-4 py-2 rounded-md text-white disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"}`}
          >
            {busy ? t("saving") : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
};

export default ConfirmDialog;
