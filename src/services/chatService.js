import { supabase } from "../lib/supabase";

export async function getOrCreateConversation(clientId, lawyerId) {

  // check existing conversation
  const { data: existing, error: findError } = await supabase
    .from("conversations")
    .select("*")
    .eq("client_id", clientId)
    .eq("lawyer_id", lawyerId)
    .order("id")
    .limit(1)
    .maybeSingle();

  // Creating one after a failed lookup could leave two conversations.
  if (findError) throw findError;

  if (existing) {
    return existing;
  }

  // create new conversation
  const { data, error } = await supabase
    .from("conversations")
    .insert({
      client_id: clientId,
      lawyer_id: lawyerId
    })
    .select()
    .single();

  if (error) throw error;

  return data;
}
