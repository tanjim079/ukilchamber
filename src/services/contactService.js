import { supabase } from "./supabaseClient";

async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

// { open }: whether the form takes messages. The database refuses them as well while it is closed.
export const getContactForm = () => call("contact_form");
// requestKey: the same for every attempt at one message, so a lost answer cannot save it twice.
// Gives { ref } only after the message is stored.
export const sendContact = ({ name, email, subject, message, language, website }, requestKey) =>
  call("submit_contact", { p_name: name, p_email: email, p_subject: subject, p_message: message, p_language: language, p_request_key: requestKey, p_website: website || null });

export const getDeletion = () => call("my_deletion_request");
export const askDeletion = () => call("request_deletion");
export const withdrawDeletion = ({ id, version }) => call("withdraw_deletion", { p_id: id, p_version: version });
export const answerDeletion = ({ id, version }, note) => call("answer_deletion_question", { p_id: id, p_version: version, p_note: note });
