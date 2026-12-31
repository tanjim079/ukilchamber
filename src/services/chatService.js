import { supabase } from "../lib/supabase";

export async function getOrCreateConversation(clientId, lawyerId) {

  const find = () => supabase
    .from("conversations")
    .select("*")
    .eq("client_id", clientId)
    .eq("lawyer_id", lawyerId)
    .order("id")
    .limit(1)
    .maybeSingle();

  // check existing conversation
  const { data: existing, error: findError } = await find();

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

  // 23505: another tab created it in the meantime, so use that one.
  if (error?.code === "23505") {
    const { data: other, error: otherError } = await find();
    if (other) return other;
    throw otherError || error;
  }

  if (error) throw error;

  return data;
}
