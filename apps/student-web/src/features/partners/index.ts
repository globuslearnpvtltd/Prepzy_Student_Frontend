/** Partners (affiliate) portal logic. Screens live in ./ui. */
export {
  partnerApi,
  partnerBaseUrl,
  partnerClient,
  partnerRoutes,
  toBankDetails,
  toCommission,
  toFriends,
  toPartnerTypes,
  toPayoutRequest,
  toPayouts,
  toPendingCommission,
  toProfile,
  toStatement,
  toSummary,
} from './api';
export type {
  BankDetails,
  CommissionBase,
  KycStatus,
  PartnerCommission,
  PartnerFriend,
  PartnerNextTier,
  PartnerPendingCommission,
  PartnerProfile,
  PartnerStatementRow,
  PartnerSummary,
  PartnerTier,
  PartnerType,
  Payout,
  PayoutRequestResult,
  PayoutStatus,
} from './api';
export { formatCity, suggestCities } from './cities';
export {
  arrangement,
  commissionBaseText,
  describeEntry,
  formatDate,
  formatDay,
  inr,
  initials,
  ordinal,
  percent,
  tierRates,
  toNameChars,
  toTenDigits,
} from './format';
export { partnerKeys, usePartnerLogout } from './hooks';
export { bankDetailsSchema, loginSchema, payoutSchema, signupDetailsSchema, signupSchema } from './schemas';
