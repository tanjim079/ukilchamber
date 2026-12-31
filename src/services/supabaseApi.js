import { supabase } from "../lib/supabase";

// Throws on failure, so callers can tell "no lawyers" from "could not load".
export const getLawyers = async () => {
  const { data, error } = await supabase
    .from("lawyers")
    .select("*");

  if (error) throw error;

  return data;
};
