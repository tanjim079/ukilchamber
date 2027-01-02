// The database stores what happened (kind) and about which booking. The sentence is made
// here, so it follows the language of the reader and holds no private details.
export function noteText(note, t) {
  const key = `note_${note.kind}`;
  const text = t(key);
  return (text === key ? t("note_other") : text).replace("{name}", note.other_name || t("nameMissing"));
}

const VIEW = { booking_requested: "pending", reschedule_requested: "reschedule", completion_reminder: "overdue" };
const ADMIN = { refund_to_review: "refund-requests", cancellation_to_review: "cancellation-requests", completion_to_review: "consultations?status=overdue", lawyer_to_review: "lawyer-verifications", payment_to_review: "reconciliation", chat_to_decide: "chat-decisions", contact_received: "contacts?status=new", deletion_to_review: "deletion-requests" };

// Where somebody can act on it. A booking is found by its reference.
export function noteLink(note, role) {
  if (ADMIN[note.kind]) return `/admin/${ADMIN[note.kind]}`;
  if (note.kind === "new_message") return "/messages"; // the list marks the chat
  if (note.kind.startsWith("deletion_")) return "/account/delete";
  const page = role === "client" ? "/profile" : "/lawyer/bookings";
  if (!note.booking_id) return role === "client" ? "/profile" : "/dashboard";
  return VIEW[note.kind] ? `${page}?status=${VIEW[note.kind]}` : `${page}?q=${note.ref}`;
}
