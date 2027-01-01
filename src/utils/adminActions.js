// Names of the recorded actions. An unknown one is shown as it is stored.
const ACTIONS = {
  super_admin_created: "actionSuperAdminCreated",
  review_requested: "actionReviewRequested",
  identity_changed: "actionIdentityChanged",
  lawyer_approved: "actionApproved",
  lawyer_rejected: "actionRejected",
  lawyer_suspended: "actionSuspended",
  cancellation_approved: "actionCancellationApproved",
  cancellation_rejected: "actionCancellationRejected",
  refund_under_review: "actionRefundReview",
  refund_approved: "actionRefundApproved",
  refund_rejected: "actionRefundRejected",
  overdue_remind: "actionOverdueRemind",
  overdue_not_held: "actionOverdueNotHeld",
};

export const actionText = (action, t) => (ACTIONS[action] ? t(ACTIONS[action]) : action);
