import { supabase } from "../services/supabaseClient";

const RETURN_KEY = "returnAfterLogin";

export async function signInWithGoogle(role, returnTo) {
  // The browser leaves the site here, so router state would be lost.
  if (returnTo) sessionStorage.setItem(RETURN_KEY, returnTo);
  else sessionStorage.removeItem(RETURN_KEY);

  await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback?role=${role}`,
    },
  });
}

// Reads the page saved above, once.
export function takeReturnPath() {
  const path = sessionStorage.getItem(RETURN_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  return path;
}
