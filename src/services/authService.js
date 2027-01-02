import { arrivedAt, supabase } from "../services/supabaseClient";

const RETURN_KEY = "returnAfterLogin";
const RECOVERY_KEY = "passwordRecoveryFor";

export async function signInWithGoogle(role, returnTo) {
  // The browser leaves the site here, so router state would be lost.
  if (returnTo) sessionStorage.setItem(RETURN_KEY, returnTo);
  else sessionStorage.removeItem(RETURN_KEY);

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      // The role only preselects an answer on /complete-profile for a new account.
      redirectTo: `${window.location.origin}/auth/callback?role=${role}`,
    },
  });
  if (error) throw error;
}

// Reads the page saved above, once.
export function takeReturnPath() {
  const path = sessionStorage.getItem(RETURN_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  return path;
}

export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw error;
}

const hasCode = (address) => new URL(address).searchParams.has("code");
let linkPending = arrivedAt.pathname === "/reset-password" && hasCode(arrivedAt);

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") sessionStorage.removeItem(RECOVERY_KEY);
});

// True only when this tab was opened by a working reset link. Being logged in is not
// enough: a dead link must not offer to change the password of whoever is logged in.
export async function checkRecovery() {
  const { error } = await supabase.auth.initialize();
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;

  // The client takes the code out of the address only after the server accepted it. In
  // another browser it ignores the code and reports no error, so the address decides.
  // (Its PASSWORD_RECOVERY event is not sent for this kind of link in version 2.98.)
  // Remembered once, because after a refresh the code is gone.
  if (linkPending && !error && userId && !hasCode(window.location.href)) sessionStorage.setItem(RECOVERY_KEY, userId);
  linkPending = false;
  return !!userId && sessionStorage.getItem(RECOVERY_KEY) === userId;
}

// Ends every session of the account, so an old one cannot go on with the old password.
export async function setNewPassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
  sessionStorage.removeItem(RECOVERY_KEY);
  await supabase.auth.signOut();
}

// Signs the same person in again, to show that it is really them. Another account never gets in this way.
export async function confirmPassword(user, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email: user.email, password });
  if (error) throw new Error(error.status === 429 ? "too_many" : error.status === 400 ? "wrong_password" : "failed");
  if (data.user?.id !== user.id) throw new Error("failed");
}
