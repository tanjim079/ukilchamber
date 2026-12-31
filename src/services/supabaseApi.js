import { supabase } from "../lib/supabase";
import { PUBLIC_LAWYER_COLUMNS } from "./lawyerColumns";

// Throws on failure, so callers can tell "no lawyers" from "could not load".
export const getLawyers = async () => {
  const { data, error } = await supabase
    .from("lawyers")
    .select(PUBLIC_LAWYER_COLUMNS);

  if (error) throw error;

  return data;
};
