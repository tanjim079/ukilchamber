// What somebody has typed or attached but not sent, per person and chat. Only in the memory of this
// tab: nothing about a case is written to the device, and a logout forgets it.
const drafts = new Map();
let login = 0;
const keyOf = (userId, conversationId) => `${userId}:${conversationId}`;

export const currentLogin = () => login;
export const getDraft = (userId, conversationId) => drafts.get(keyOf(userId, conversationId)) || {};
// since: the login under which the page was opened. A page that closes because of a logout must not
// leave anything behind.
export function keepDraft(userId, conversationId, draft, since) {
  if (since !== login) return;
  if (draft.text || draft.attached || draft.failed?.length) drafts.set(keyOf(userId, conversationId), draft);
  else drafts.delete(keyOf(userId, conversationId));
}
export function clearDrafts() {
  login++;
  drafts.clear();
}
