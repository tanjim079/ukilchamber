// Remembers a chosen slot while the visitor logs in. Kept for this tab only.
const KEY = "bookingDraft";

export function saveDraft(lawyerId, date, time) {
  sessionStorage.setItem(KEY, JSON.stringify({ lawyerId, date, time }));
}

// Returns the draft once, and only for the same lawyer.
export function takeDraft(lawyerId) {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY));
    if (draft?.lawyerId !== lawyerId) return null;
    sessionStorage.removeItem(KEY);
    return draft;
  } catch {
    return null;
  }
}
