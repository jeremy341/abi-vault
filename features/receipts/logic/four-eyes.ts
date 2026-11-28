export type FourEyesDecisionInput = {
  fourEyes: boolean;
  currentUserId: string;
  uploadedById: string | null;
  transactionCreatedById: string | null;
  hasSecondReviewer: boolean;
};

export function needsOtherReviewer(input: FourEyesDecisionInput) {
  return input.fourEyes
    && input.hasSecondReviewer
    && (input.uploadedById === input.currentUserId || input.transactionCreatedById === input.currentUserId);
}
