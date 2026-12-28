/**
 * DHD request details in this adapter have not been checked against official tenant documentation
 * or confirmed with a DHD non-production account. Keep external requests disabled until both are
 * reviewed and the adapter tests are updated from the authoritative contract.
 */
export const DHD_API_CONTRACT_VERIFIED = false;

export const DHD_API_NOT_READY_MESSAGE =
  "DHD EcoTrack is locked: obtain the official API contract and a non-production DHD test account, verify this adapter against them, then explicitly unlock it in code.";
