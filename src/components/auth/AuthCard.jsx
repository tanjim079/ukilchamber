import { Link } from "react-router-dom";
import { AiOutlineHome } from "react-icons/ai";
import { useTranslation } from "../../hooks/useTranslation";
import logo from "../../../public/logo drk.png";

// The frame of the login pages, for the other account pages.
const AuthCard = ({ title, subtitle, children }) => {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto w-full sm:max-w-md">
        <div className="flex justify-between items-center">
          <Link
            to="/"
            className="flex items-center gap-2 text-blue-600 hover:text-blue-500 font-medium bg-gray-100 px-4 py-2 rounded-lg shadow hover:bg-gray-200 transition"
          >
            <AiOutlineHome className="text-xl" /> {t("home")}
          </Link>
          <img src={logo} className="h-24" alt="" />
        </div>
        <h1 className="mt-6 text-center text-3xl font-extrabold text-gray-900">{title}</h1>
        {subtitle && <p className="mt-2 text-center text-sm text-gray-600">{subtitle}</p>}
      </div>
      <div className="mt-8 sm:mx-auto w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow rounded-lg sm:px-10">{children}</div>
      </div>
    </div>
  );
};

export default AuthCard;
