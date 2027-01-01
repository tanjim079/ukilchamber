import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "../../hooks/useTranslation";

const inputStyle =
  "appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm";

// Label and input together. Everything else is passed on to the input.
export const Field = ({ label, name, options, hint, ...rest }) => (
  <div>
    <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
    {options ? (
      <select id={name} name={name} className={inputStyle} {...rest}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    ) : (
      <input id={name} name={name} className={inputStyle} {...rest} />
    )}
    {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
  </div>
);

export const PasswordField = ({ label, name, hint, ...rest }) => {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <div className="relative">
        <input id={name} name={name} type={visible ? "text" : "password"} className={`${inputStyle} pr-12`} {...rest} />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={t(visible ? "hidePassword" : "showPassword")}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 px-3 text-gray-500 hover:text-gray-700"
        >
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
};

export const SubmitButton = ({ busy, children }) => (
  <button
    type="submit"
    disabled={busy}
    className="w-full flex justify-center py-2 px-4 rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
  >
    {children}
  </button>
);
