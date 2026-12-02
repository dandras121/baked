// Team and access (§9.15; 944:8721, phone 1251:10026, Edit 1801:13103): the words, the checks and the device lines.
import { isEmail } from "@/lib/contact";
import { londonDate } from "@/lib/london-time";

export type Role = "owner" | "helper";

/** The role's two lines: in a person's row (944:8780 / 944:8798) and in WHAT EACH ROLE MAY DO (Appendix A.3). */
export const ROLES: Record<
  Role,
  { label: string; short: string; long: string }
> = {
  owner: {
    label: "Owner",
    short: "Everything",
    long: "Everything, including money, settings and access.",
  },
  helper: {
    label: "Helper",
    short: "Today and orders only",
    long: "Today and orders: hand over, Nobody was in, collection time, change date, address and inscription. No money, prices, sizes, export or delete.",
  },
};

export const TEAM_WORDS = {
  cardNote:
    "A helper never sees a card number — nobody does. Payments live in Stripe.",
  devicesNote:
    "Signing a device out ends that session immediately. There is no password to change.",
  editNote: (first: string) =>
    `A new address must not already be on the team. Sign-in codes go to the new address from now on; ${first} stays signed in.`,
  removeLine: (first: string) =>
    `${first} will be signed out on all devices now.`,
  lastOwner: "There must be at least one owner — nothing was changed.",
  taken: "That address is already on the team — nothing was saved.",
  name: "Between 2 and 80 characters.",
  email: "That does not look like a full email address.",
  failed: "Nothing was saved — please try again.",
  signedOut: "You are signed out — sign in again. Nothing was changed.",
  gone: "That person is no longer on the team.",
  /** Invite someone (§9.15): nothing is sent in either case. */
  alreadyOn: (first: string) => `${first} is already on the team.`,
  alreadyInvited: (first: string) =>
    `${first} already has an invite — use Resend.`,
  role: "Choose Helper or Owner.",
  inviteSent: (email: string) => `Invite sent to ${email}.`,
  resent: (email: string) =>
    `Invite sent again to ${email} — the earlier link no longer works.`,
  withdrawLine: "The link in the e-mail stops working at once.",
  inviteNote:
    "They get an e-mail with a link that works for 7 days. Opening it changes nothing until they press Join the team.",
  withdrawn: (name: string) => `${name}'s invite is withdrawn.`,
  inviteGone: "That invite is no longer open — nothing was sent.",
};

/** The invite link (§8.3): 7 days; a new one (Resend) ends the earlier link. */
export const INVITE = { days: 7 } as const;

/** Join the team (§9.2 Invited person). */
export const JOIN_WORDS = {
  title: (role: Role) => `Join Baked by Linda as ${ROLES[role].label}`,
  line: (first: string, email: string) =>
    `Hello ${first}. Joining signs you in on this device; next time, sign in with a code sent to ${email}.`,
  button: "Join the team",
  gone: "This invite has been used or has run out — ask Linda for a new one.",
  goneTitle: "This invite cannot be used",
  failed: "Nothing has changed — please try again.",
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** “Invited 2 Dec” (London; the year when not this year), and “· the link has run out” once it has. */
export function invitedLine(at: Date, expiresAt: Date, now: Date) {
  const [y, m, d] = londonDate(at).split("-").map(Number);
  const year = y === Number(londonDate(now).slice(0, 4)) ? "" : ` ${y}`;
  const ran = expiresAt <= now ? " · the link has run out" : "";
  return `Invited ${d} ${MONTHS[m - 1]}${year}${ran}`;
}

export type InviteInput = MemberInput & { role: string };
export type InviteErrors = MemberErrors & { role?: string };

/** Invite someone (§9.15): name 2–80, a full address, Helper or Owner (none chosen until Linda picks one). */
export function checkInvite(
  v: InviteInput,
):
  | { ok: true; value: MemberInput & { role: Role } }
  | { ok: false; errors: InviteErrors } {
  const r = checkMember(v);
  const errors: InviteErrors = r.ok ? {} : { ...r.errors };
  const role = v.role === "owner" || v.role === "helper" ? v.role : null;
  if (!role) errors.role = TEAM_WORDS.role;
  return r.ok && role
    ? { ok: true, value: { ...r.value, role } }
    : { ok: false, errors };
}

/** “2 people can sign in” (944:8762). */
export const peopleLine = (n: number) =>
  `${n} ${n === 1 ? "person" : "people"} can sign in`;

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;

export type MemberInput = { name: string; email: string };
export type MemberErrors = Partial<Record<keyof MemberInput, string>>;

/** Edit a member (§9.15): name 2–80, a full e-mail address (kept lower-case). */
export function checkMember(
  v: MemberInput,
): { ok: true; value: MemberInput } | { ok: false; errors: MemberErrors } {
  const name = (v.name ?? "").trim().replace(/\s+/g, " ");
  const email = (v.email ?? "").trim().toLowerCase();
  const errors: MemberErrors = {};
  if (name.length < 2 || name.length > 80) errors.name = TEAM_WORDS.name;
  if (!isEmail(email)) errors.email = TEAM_WORDS.email;
  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, value: { name, email } };
}

/** “last used 2 minutes ago” · “just now” · “yesterday” · “3 days ago” (944:8811), London days. */
export function lastUsed(at: Date, now: Date) {
  const mins = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60_000));
  if (mins < 1) return "last used just now";
  if (mins < 60) return `last used ${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `last used ${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "last used yesterday" : `last used ${days} days ago`;
}

/**
 * A signed-in device's name (§9.15): “This device” for the one in use; yours elsewhere “{browser} on {OS}”; someone
 * else's “{First name} · {browser} on {OS}”.
 */
export function deviceLabel(d: {
  current: boolean;
  mine: boolean;
  device: string;
  name: string;
}) {
  if (d.current) return "This device";
  const what = d.device || "A browser";
  return d.mine ? what : `${firstName(d.name)} · ${what}`;
}

/** The line under a device: “Winchburgh · last used yesterday” — the place left out when the host gave none. */
export const deviceLine = (place: string | null, used: Date, now: Date) =>
  [place, lastUsed(used, now)].filter(Boolean).join(" · ");
