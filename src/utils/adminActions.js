// Names of the recorded actions. An unknown one is shown as it is stored.
const ACTIONS = {
  super_admin_created: "actionSuperAdminCreated",
  review_requested: "actionReviewRequested",
  identity_changed: "actionIdentityChanged",
  lawyer_approved: "actionApproved",
  lawyer_rejected: "actionRejected",
  lawyer_suspended: "actionSuspended",
};

export const actionText = (action, t) => (ACTIONS[action] ? t(ACTIONS[action]) : action);
