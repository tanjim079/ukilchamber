import { useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { homeFor, safePath } from "../../utils/accountRoutes";
import AccountProblem from "./AccountProblem";
import PageSpinner from "../common/PageSpinner";

// Login and sign-up pages. Someone who is signed in moves on to the page they
// wanted, or to the start page of their role.
const GuestRoute = ({ children }) => {
  const { isAuthenticated, loading, registering, role, accountState } = useAuth();
  const from = safePath(useLocation().state?.from);
  const formShown = useRef(false);

  if (isAuthenticated && !loading && !registering) {
    if (accountState !== "ready") return <AccountProblem />;
    if (!role) return <Navigate to="/complete-profile" replace state={{ from }} />;
    return <Navigate to={from || homeFor(role)} replace />;
  }

  // Once the form is on screen it stays, with what was typed in it.
  if (loading && !formShown.current) return <PageSpinner />;
  formShown.current = true;

  return children;
};

export default GuestRoute;
