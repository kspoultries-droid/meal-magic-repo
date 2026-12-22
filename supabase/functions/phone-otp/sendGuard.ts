export type SendPurpose = "login" | "link";
export type SendBlock = "not_signed_in" | "phone_taken" | "too_many_codes";

/** Hourly cap on refused link requests per account, so the pre-send check cannot be used to look up numbers. */
export const MAX_REFUSED_LINKS = 8;

/**
 * Decides, before any SMS is paid for, whether a code may be sent.
 * Linking a number that another account already verified is refused up front;
 * phone login keeps its own post-code rules, and older clients send no purpose.
 */
export function sendBlockReason(
  purpose: SendPurpose | undefined,
  userId: string | null,
  ownerId: string | null,
  refusedThisHour = 0,
): SendBlock | null {
  if (purpose !== "link") return null;
  if (!userId) return "not_signed_in";
  if (refusedThisHour >= MAX_REFUSED_LINKS) return "too_many_codes";
  return ownerId && ownerId !== userId ? "phone_taken" : null;
}
