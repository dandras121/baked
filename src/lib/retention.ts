// How long each kind of record is kept (§10.10, the 03:00 row of §12). The jobs in src/db/retention-repo.ts use these.

export const RETENTION = {
  /** Allergy notes and dietary answers: days after the last handover date, or after a complaint in that time. */
  allergyDays: 90,
  /** Drafts given up (status `abandoned`): days after their last activity. */
  abandonedDays: 30,
  /** Enquiries that did not become an order: months after sending. */
  enquiryMonths: 12,
  /** Possible-spam enquiries and complaints, contact messages: days after sending. */
  spamDays: 30,
  /** Complaints without a matched order, and orders (after their date): years. */
  years: 6,
  /** The e-mail send log: days; never-twice keys of a kept order, enquiry or complaint stay, emptied. */
  sendLogDays: 30,
  /** Team invites nobody used: days after the link ran out (Bohoka 2026-12-10, „A”). */
  expiredInviteDays: 30,
} as const;

/** What Order detail, Print and the CSV show for a cleared allergy note (§10.10). */
export const ALLERGY_CLEARED = "Cleared after 90 days";

/** The allergy note as the admin shows it: the note, “Cleared after 90 days” once cleared, or null for none. */
export const allergyShown = (o: {
  allergyNote: string | null;
  allergyClearedAt: Date | null;
}) => (o.allergyClearedAt ? ALLERGY_CLEARED : o.allergyNote);
