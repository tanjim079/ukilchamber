import { Navigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

// Keeps old /messages links working by sending them to the list of each role.
const Messages = () => {
  const { isLawyer } = useAuth();

  if (isLawyer) return <Navigate to="/dashboard" replace state={{ view: "messages" }} />;
  return <Navigate to="/client-messages" replace />;
};

export default Messages;
