import { useCallback, useState, useEffect, useContext, createContext, useRef } from "react";
import { useTranslation } from "../hooks/useTranslation";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { clearDrafts } from "../chat/drafts";
import { supabase } from "../services/supabaseClient";
import { getAccount, isOutdated, registerProfile } from "../services/accountService";

// create context
export const AuthContext = createContext(null);

const NO_ACCOUNT = { userId: null, state: "loading", data: null };

// provider
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  // state: loading, ready, failed, or outdated (the database does not know this app version)
  const [account, setAccount] = useState(NO_ACCOUNT);
  // True while a sign-up is between its two steps, so no page reacts to the half-made account.
  const [registering, setRegistering] = useState(false);
  // True after the session ended without pressing "log out" here.
  const [sessionEnded, setSessionEnded] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const currentId = useRef(null);
  const leaving = useRef(false);
  const lastAsk = useRef(0);

  // =========================
  // Listen for auth session
  // =========================
  useEffect(() => {
    const show = (session) => {
      const next = session?.user || null;
      const hadUser = currentId.current !== null;
      // Another person, or nobody: what the last one saw, typed or listened to must not stay.
      if (hadUser && currentId.current !== (next?.id ?? null)) {
        queryClient.clear();
        clearDrafts();
        supabase.removeAllChannels();
      }
      currentId.current = next?.id ?? null;
      // A refreshed token brings a new but equal user object; keep the old one.
      setUser((old) => (old && next && old.id === next.id && old.email === next.email ? old : next));
      if (next) setSessionEnded(false);
      else if (hadUser && !leaving.current) setSessionEnded(true);
    };

    supabase.auth.getSession().then(({ data }) => {
      show(data.session);
      setSessionLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => show(session));

    return () => listener.subscription.unsubscribe();
  }, [queryClient]);

  // =========================
  // Role and status, from the database
  // =========================
  const userId = user?.id ?? null;

  const refreshAccount = useCallback(async () => {
    const id = currentId.current;
    if (!id) return null;
    const ask = ++lastAsk.current;
    try {
      const data = await getAccount();
      // A slow older answer must not replace a newer one.
      if (currentId.current === id && lastAsk.current === ask) setAccount({ userId: id, state: "ready", data });
      return data;
    } catch (err) {
      console.error("Account error:", err);
      if (currentId.current !== id || lastAsk.current !== ask) return null;
      const outdated = isOutdated(err);
      // A failed check in the background does not take a working page away.
      setAccount((old) => (old.userId === id && old.state === "ready" && !outdated ? old : { userId: id, state: outdated ? "outdated" : "failed", data: null }));
      return null;
    }
  }, []);

  useEffect(() => {
    if (!userId) return setAccount(NO_ACCOUNT);
    refreshAccount();

    // An admin may have changed the status while this tab was in the background.
    const check = () => document.visibilityState === "visible" && refreshAccount();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [userId, refreshAccount]);

  const retryAccount = useCallback(() => {
    setAccount(NO_ACCOUNT);
    return refreshAccount();
  }, [refreshAccount]);

  // =========================
  // LOGIN
  // =========================
  // The login page moves on by itself once the role is known (see GuestRoute).
  // A wrong login page no longer logs the person out: they simply land on their own home.
  const login = async (email, password) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  };

  // =========================
  // REGISTER
  // =========================
  // Returns "ready", or "confirm" when the email address must be confirmed first.
  // If the second step fails, the account exists without a profile, and the app
  // opens /complete-profile with these answers filled in.
  const register = async ({ email, password, role, ...form }) => {
    setRegistering(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          // Hints for /complete-profile. They decide nothing.
          data: { role, ...form },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) throw error;
      if (!data.session) return "confirm";

      await registerProfile(role, form).catch((err) => console.error("Register error:", err));
      currentId.current = data.session.user.id;
      await refreshAccount();
      return "ready";
    } finally {
      setRegistering(false);
    }
  };

  // =========================
  // LOGOUT
  // =========================
  const logout = async () => {
    // Leave first: on a private page, losing the user would open the login page.
    leaving.current = true;
    navigate("/");
    const { error } = await supabase.auth.signOut();
    leaving.current = false;
    // Offline, the session is still there. On a shared computer the person must know.
    if (error) alert(t("logoutFailed"));
  };

  const known = account.userId === userId && account.state !== "loading";
  const role = known ? account.data?.role ?? null : null;

  const value = {
    user,
    role,
    account: known ? account.data : null,
    accountState: known ? account.state : "loading",
    loading: sessionLoading || (!!user && !known),
    registering,
    sessionEnded,
    login,
    register,
    logout,
    refreshAccount,
    retryAccount,
    isAuthenticated: !!user,
    isLawyer: role === "lawyer",
    isClient: role === "client",
    isAdmin: role === "admin" || role === "super_admin",
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// =========================
// useAuth hook (IMPORTANT)
// =========================
export const useAuth = () => {
  return useContext(AuthContext);
};

export default AuthContext;
