import { supabase } from "./supabaseClient";

// Every booking of the signed-in person with the state of its chat. The database decides
// the state and shows the other side's name only, never an email address or phone number.
export async function getConsultations() {
  const { data, error } = await supabase
    .rpc("my_consultations")
    .order("booking_date", { ascending: true });
  if (error) throw error;
  return data;
}
