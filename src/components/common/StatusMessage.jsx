import { useTranslation } from "../../hooks/useTranslation";

const styles = {
  error: "bg-red-50 border-red-200 text-red-700",
  success: "bg-green-50 border-green-200 text-green-700",
  warning: "bg-yellow-50 border-yellow-200 text-yellow-800",
  info: "bg-blue-50 border-blue-200 text-blue-700",
};

// Inline result of an action. Pass onRetry to offer another attempt.
const StatusMessage = ({ type = "error", onRetry, className = "", children }) => {
  const { t } = useTranslation();

  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={`border rounded-lg px-4 py-3 ${styles[type]} ${className}`}
    >
      {children}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="block mt-3 mx-auto px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition"
        >
          {t("tryAgain")}
        </button>
      )}
    </div>
  );
};

export default StatusMessage;
