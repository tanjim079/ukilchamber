import { supabase } from "./supabaseClient";

// Role and status of the signed-in account, decided by the database.
export async function getAccount() {
  const { data, error } = await supabase.rpc("my_account");
  if (error) throw error;
  return data;
}

// Safe to repeat: it completes a profile but never replaces one.
export async function registerProfile(role, form) {
  const { error } = await supabase.rpc("register_profile", {
    p_role: role,
    p_first_name: form.firstName,
    p_last_name: form.lastName,
    p_phone: form.phone,
    p_specialization: form.specialization || null,
    p_bar_number: form.barNumber || null,
    p_experience: String(form.experience ?? "") || null,
  });
  if (error) throw error;
}

// A rejected lawyer asks for a new review after correcting the profile.
export async function requestReview() {
  const { error } = await supabase.rpc("request_review");
  if (error) throw error;
}

// PostgREST's code for "no such function": the page is newer than the database.
export const isOutdated = (error) => error?.code === "PGRST202";
