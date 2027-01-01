import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { homeFor } from "../../utils/accountRoutes";
import AccountProblem from "./AccountProblem";
import PageSpinner from "../common/PageSpinner";

// Decides what to show; the database decides what may be read or changed.
// roles: who may see the page (everyone signed in when left out)
// profileOptional: also accounts that have no role yet
// approved: only lawyers whose profile was approved
const ProtectedRoute = ({ children, roles, approved = false, profileOptional = false, loginPath = "/client-login" }) => {
  const { isAuthenticated, loading, role, account, accountState } = useAuth();
  const location = useLocation();
  const here = location.pathname + location.search;

  if (loading) return <PageSpinner />;
  if (!isAuthenticated) return <Navigate to={loginPath} replace state={{ from: here }} />;
  if (accountState !== "ready") return <AccountProblem />;
  if (!role && !profileOptional) return <Navigate to="/complete-profile" replace state={{ from: here }} />;
  if (roles && !roles.includes(role)) return <Navigate to={homeFor(role)} replace />;
  if (approved && account.status !== "approved") return <Navigate to="/dashboard" replace />;

  return children;
};

export default ProtectedRoute;
