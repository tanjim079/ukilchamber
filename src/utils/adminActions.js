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
  payment_accept: "actionPaymentAccept",
  payment_refund: "actionPaymentRefund",
  payment_dismiss: "actionPaymentDismiss",
  refund_opened: "actionRefundOpened",
  refund_sent: "actionRefundSent",
  refund_sent_by_hand: "actionRefundSentByHand",
  refund_confirmed_by_hand: "actionRefundConfirmedByHand",
  refund_found: "actionRefundFound",
  refund_not_sent: "actionRefundNotSent",
  issue_resolved: "actionIssueResolved",
  overdue_remind: "actionOverdueRemind",
  overdue_not_held: "actionOverdueNotHeld",
};

export const actionText = (action, t) => (ACTIONS[action] ? t(ACTIONS[action]) : action);
