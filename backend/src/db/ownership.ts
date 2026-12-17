export interface OwnedRecord {
  userId?: number | null;
  sessionId?: string | null;
}

/** Legacy rows with no owner stay readable. A user id wins over a leftover guest session. */
export function ownsListing(listing: OwnedRecord, requester: OwnedRecord): boolean {
  const hasUser = listing.userId != null;
  const hasSession = listing.sessionId != null && listing.sessionId !== '';
  if (!hasUser && !hasSession) return true;

  if (hasUser) return requester.userId != null && listing.userId === requester.userId;
  return requester.userId == null && requester.sessionId === listing.sessionId;
}
