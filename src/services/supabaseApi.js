import { supabase } from "../lib/supabase";
import { PUBLIC_LAWYER_COLUMNS } from "./lawyerColumns";

// Throws on failure, so callers can tell "no lawyers" from "could not load".
export const getLawyers = async () => {
  const { data, error } = await supabase
    .from("lawyers")
    .select(PUBLIC_LAWYER_COLUMNS)
    // The database may also show a lawyer the own row, which is not for the public list.
    .eq("approval_status", "approved");

  if (error) throw error;

  return data;
};

// One approved lawyer for the public profile, or null
export const getLawyer = async (id) => {
  const { data, error } = await supabase.from("lawyers").select(PUBLIC_LAWYER_COLUMNS).eq("id", id).eq("approval_status", "approved").maybeSingle();
  if (error) throw error;
  return data;
};
