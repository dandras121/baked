"use client";

import { useState } from "react";
import {
  changeRoleAction,
  editMemberAction,
  inviteAction,
  removeMemberAction,
  resendInviteAction,
  signOutDeviceAction,
  withdrawInviteAction,
  type TeamResult,
} from "@/app/admin/(shell)/team/actions";
import form from "@/components/admin/add-order/add-order.module.css";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field-error";
import { Overlay } from "@/components/ui/overlay";
import type { TeamView } from "@/db/team-admin-repo";
import {
  firstName,
  peopleLine,
  ROLES,
  TEAM_WORDS,
  type InviteErrors,
  type MemberErrors,
  type Role,
} from "@/lib/admin/team";
import styles from "./team.module.css";

type Person = TeamView["people"][number];
type Line = { text: string; error?: boolean } | null;

const OUTCOME_WORDS: Record<string, string> = {
  "last-owner": TEAM_WORDS.lastOwner,
  gone: TEAM_WORDS.gone,
  taken: TEAM_WORDS.taken,
  "signed-out": TEAM_WORDS.signedOut,
  failed: TEAM_WORDS.failed,
};

/**
 * Team and access (§9.15; 944:8721, phone 1251:10026): everyone who can sign in with their role — “You” is a label,
 * the others have Change access (Helper · Owner, Edit name and e-mail, Remove from the team); WHAT EACH ROLE MAY DO;
 * SIGNED IN RIGHT NOW with Sign out per device. Invite someone (9.7f): open invites as rows with Resend · Withdraw.
 * Owner only.
 */
export function TeamScreen({ initial }: { initial: TeamView }) {
  const [view, setView] = useState(initial);
  const [line, setLine] = useState<Line>(null);
  const [access, setAccess] = useState<Person | null>(null);
  const [removing, setRemoving] = useState<Person | null>(null);
  const [editing, setEditing] = useState<Person | null>(null);
  const [inviting, setInviting] = useState(false);
  const [withdrawing, setWithdrawing] = useState<Person | null>(null);

  /** Takes a save's answer: the fresh screen, and the line to show (or the error for the dialog). */
  const take = (r: TeamResult, done: string): string | null => {
    if ("view" in r) setView(r.view);
    if (r.kind === "saved") {
      setLine({ text: done });
      return null;
    }
    if (r.kind === "conflict") return r.line;
    if (r.kind === "invalid") return TEAM_WORDS.failed;
    return OUTCOME_WORDS[r.kind] ?? TEAM_WORDS.failed;
  };

  return (
    <>
      <div className={styles.head}>
        <div>
          <h1 className={styles.title}>Team</h1>
          <p className={styles.subtitle}>{peopleLine(view.active)}</p>
        </div>
        <Button
          className={styles.invite}
          onClick={() => {
            setLine(null);
            setInviting(true);
          }}
        >
          Invite someone
        </Button>
      </div>
      {line && (
        <p
          className={line.error ? styles.error : styles.saved}
          role={line.error ? "alert" : "status"}
        >
          {line.text}
        </p>
      )}
      <ul className={styles.people} aria-label="Team">
        {view.people.map((p) => (
          <li key={p.id} className={styles.person}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo-mark.svg" alt="" className={styles.mark} />
            <span className={styles.who}>
              <span className={styles.name}>{p.name}</span>
              <span className={styles.email}>{p.email}</span>
            </span>
            <span className={styles.role}>
              <span className={styles.roleName}>{ROLES[p.role].label}</span>
              <span className={styles.roleShort}>
                <span className={styles.phoneDot}>{" · "}</span>
                {p.invited ?? ROLES[p.role].short}
              </span>
            </span>
            {p.invited ? (
              <span className={styles.inviteActions}>
                <button
                  type="button"
                  className={styles.signOut}
                  aria-label={`Resend the invite: ${p.name}`}
                  onClick={async () => {
                    setLine(null);
                    const r = await resendInviteAction(p.id);
                    if ("view" in r) setView(r.view);
                    setLine(
                      r.kind === "sent"
                        ? { text: TEAM_WORDS.resent(r.email) }
                        : {
                            text:
                              r.kind === "gone"
                                ? TEAM_WORDS.inviteGone
                                : (OUTCOME_WORDS[r.kind] ?? TEAM_WORDS.failed),
                            error: true,
                          },
                    );
                  }}
                >
                  Resend
                </button>
                <button
                  type="button"
                  className={styles.signOut}
                  aria-label={`Withdraw the invite: ${p.name}`}
                  onClick={() => {
                    setLine(null);
                    setWithdrawing(p);
                  }}
                >
                  Withdraw
                </button>
              </span>
            ) : p.you ? (
              <span className={styles.you}>You</span>
            ) : (
              <Button
                variant="outline"
                className={styles.action}
                aria-label={`Change access: ${p.name}`}
                onClick={() => {
                  setLine(null);
                  setAccess(p);
                }}
              >
                Change access
              </Button>
            )}
          </li>
        ))}
      </ul>

      <div className={styles.cards}>
        <section className={styles.card} aria-labelledby="t-roles">
          <h2 id="t-roles" className={styles.eyebrow}>
            What each role may do
          </h2>
          <dl className={styles.roles}>
            {(["owner", "helper"] as const).map((r) => (
              <div key={r}>
                <dt>{ROLES[r].label}</dt>
                <dd>{ROLES[r].long}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.note}>{TEAM_WORDS.cardNote}</p>
        </section>
        <section className={styles.card} aria-labelledby="t-devices">
          <h2 id="t-devices" className={styles.eyebrow}>
            Signed in right now
          </h2>
          <ul className={styles.devices}>
            {view.devices.map((d) => (
              <li key={d.key} className={styles.device}>
                <span>
                  <span className={styles.deviceName}>{d.label}</span>
                  <span className={styles.deviceLine}>{d.line}</span>
                </span>
                {d.current ? (
                  <form action="/admin/sign-out" method="post">
                    <button
                      type="submit"
                      className={styles.signOut}
                      aria-label="Sign out: this device"
                    >
                      Sign out
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className={styles.signOut}
                    aria-label={`Sign out: ${d.label}`}
                    onClick={async () => {
                      const r = await signOutDeviceAction(d.key);
                      const err = take(r, `Signed out: ${d.label}.`);
                      if (err) setLine({ text: err, error: true });
                    }}
                  >
                    Sign out
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className={`${styles.note} ${styles.ruled}`}>
            {TEAM_WORDS.devicesNote}
          </p>
        </section>
      </div>

      <AccessDialog
        person={access}
        onClose={() => setAccess(null)}
        onEdit={(p) => {
          setAccess(null);
          setEditing(p);
        }}
        onRemove={(p) => {
          setAccess(null);
          setRemoving(p);
        }}
        save={async (p, role) => {
          const r = await changeRoleAction(p.id, role, p.version);
          return take(
            r,
            `Saved — ${firstName(p.name)} is ${role === "owner" ? "an Owner" : "a Helper"} from their next click.`,
          );
        }}
      />
      <Overlay
        open={removing !== null}
        onClose={() => setRemoving(null)}
        title={
          removing
            ? `Remove ${firstName(removing.name)} from the team?`
            : "Remove from the team?"
        }
        description={
          removing ? TEAM_WORDS.removeLine(firstName(removing.name)) : undefined
        }
        classNames={{ body: styles.dialogBody }}
      >
        <Confirm
          label="Remove from the team"
          onCancel={() => setRemoving(null)}
          onConfirm={async () => {
            if (!removing) return null;
            const r = await removeMemberAction(removing.id);
            const err = take(
              r,
              `${removing.name} is no longer on the team and is signed out.`,
            );
            if (!err) setRemoving(null);
            return err;
          }}
        />
      </Overlay>
      <Overlay
        open={withdrawing !== null}
        onClose={() => setWithdrawing(null)}
        title={
          withdrawing
            ? `Withdraw ${firstName(withdrawing.name)}’s invite?`
            : "Withdraw the invite?"
        }
        description={TEAM_WORDS.withdrawLine}
        classNames={{ body: styles.dialogBody }}
      >
        <Confirm
          label="Withdraw the invite"
          onCancel={() => setWithdrawing(null)}
          onConfirm={async () => {
            if (!withdrawing) return null;
            const r = await withdrawInviteAction(withdrawing.id);
            const err = take(r, TEAM_WORDS.withdrawn(withdrawing.name));
            if (!err) setWithdrawing(null);
            return r.kind === "gone" ? TEAM_WORDS.inviteGone : err;
          }}
        />
      </Overlay>
      <InviteDialog
        open={inviting}
        onClose={() => setInviting(false)}
        onSent={(r) => {
          if ("view" in r) setView(r.view);
          if (r.kind === "sent")
            setLine({ text: TEAM_WORDS.inviteSent(r.email) });
        }}
      />
      <EditDialog
        person={editing}
        onClose={() => setEditing(null)}
        onSaved={(r, p) => take(r, `Saved — ${p}.`)}
      />
    </>
  );
}

/** A confirm's two buttons and its error line. */
function Confirm({
  label,
  onConfirm,
  onCancel,
}: {
  label: string;
  onConfirm: () => Promise<string | null>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.buttons}>
        <Button
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setError(await onConfirm());
            setBusy(false);
          }}
        >
          {label}
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Not now
        </Button>
      </div>
    </>
  );
}

/** Change access (§9.15): Helper · Owner (Save), Edit name and e-mail, Remove from the team. Not drawn (Proposal). */
function AccessDialog({
  person,
  onClose,
  onEdit,
  onRemove,
  save,
}: {
  person: Person | null;
  onClose: () => void;
  onEdit: (p: Person) => void;
  onRemove: (p: Person) => void;
  save: (p: Person, role: Role) => Promise<string | null>;
}) {
  const [role, setRole] = useState<Role>("helper");
  const [seen, setSeen] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (person !== seen) {
    setSeen(person);
    if (person) setRole(person.role);
    setError(null);
  }
  const first = person ? firstName(person.name) : "";
  return (
    <Overlay
      open={person !== null}
      onClose={onClose}
      eyebrow={person ? `Team · ${ROLES[person.role].label}` : undefined}
      title={`${first}’s access`}
      classNames={{ body: styles.dialogBody }}
    >
      <form
        className={styles.dialogBody}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!person) return;
          setBusy(true);
          const err = await save(person, role);
          setBusy(false);
          if (err) setError(err);
          else onClose();
        }}
      >
        <fieldset className={styles.pick}>
          <legend className={styles.label}>Access</legend>
          {(["helper", "owner"] as const).map((r) => (
            <label key={r} className={styles.choice}>
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
              />
              <span>
                <span className={styles.choiceName}>{ROLES[r].label}</span>
                <span className={styles.choiceLine}>{ROLES[r].short}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.buttons}>
          <Button type="submit" busy={busy} disabled={person?.role === role}>
            Save
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Not now
          </Button>
        </div>
        <div className={styles.more}>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => person && onEdit(person)}
          >
            Edit name and e-mail
          </button>
          <button
            type="button"
            className={`${styles.textButton} ${styles.danger}`}
            onClick={() => person && onRemove(person)}
          >
            Remove from the team
          </button>
        </div>
      </form>
    </Overlay>
  );
}

/** Edit a member (1801:13103): Name, E-mail, the note, Save · Not now. */
function EditDialog({
  person,
  onClose,
  onSaved,
}: {
  person: Person | null;
  onClose: () => void;
  onSaved: (r: TeamResult, name: string) => string | null;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [seen, setSeen] = useState<Person | null>(null);
  const [errors, setErrors] = useState<MemberErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (person !== seen) {
    setSeen(person);
    setName(person?.name ?? "");
    setEmail(person?.email ?? "");
    setErrors({});
    setError(null);
  }
  const first = person ? firstName(person.name) : "";
  return (
    <Overlay
      open={person !== null}
      onClose={onClose}
      eyebrow={person ? `Team · ${ROLES[person.role].label}` : undefined}
      title={`Edit ${first}`}
      classNames={{ body: styles.dialogBody }}
    >
      <form
        className={styles.dialogBody}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (!person) return;
          setBusy(true);
          const r = await editMemberAction(
            person.id,
            { name, email },
            person.version,
          );
          setBusy(false);
          if (r.kind === "invalid") {
            setErrors(r.errors);
            setError(null);
            return;
          }
          setErrors({});
          if (r.kind === "taken") {
            if ("view" in r) onSaved(r, name);
            setErrors({ email: TEAM_WORDS.taken });
            return;
          }
          const err = onSaved(r, name.trim().replace(/\s+/g, " "));
          if (err) setError(err);
          else onClose();
        }}
      >
        <div className={form.field}>
          <label htmlFor="t-name" className={styles.label}>
            Name
          </label>
          <input
            id="t-name"
            className={`${form.input} ${styles.input}`}
            value={name}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby="t-name-error"
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError id="t-name-error" message={errors.name ?? null} />
        </div>
        <div className={form.field}>
          <label htmlFor="t-email" className={styles.label}>
            E-mail
          </label>
          <input
            id="t-email"
            type="email"
            className={`${form.input} ${styles.input}`}
            value={email}
            autoComplete="off"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby="t-email-error t-email-note"
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError id="t-email-error" message={errors.email ?? null} />
        </div>
        <p id="t-email-note" className={styles.note}>
          {TEAM_WORDS.editNote(first)}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.buttons}>
          <Button type="submit" busy={busy} className={styles.save}>
            Save
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Not now
          </Button>
        </div>
      </form>
    </Overlay>
  );
}

/** Invite someone (§9.15; not drawn): Name, E-mail, Helper · Owner (none chosen), the note, Send the invite · Not now. */
function InviteDialog({
  open,
  onClose,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  onSent: (r: TeamResult) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [errors, setErrors] = useState<InviteErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    // Opens empty every time (§0.6).
    if (open) {
      setName("");
      setEmail("");
      setRole("");
      setErrors({});
      setError(null);
    }
  }
  return (
    <Overlay
      open={open}
      onClose={onClose}
      eyebrow="Team"
      title="Invite someone"
      classNames={{ body: styles.dialogBody }}
    >
      <form
        className={styles.dialogBody}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await inviteAction({ name, email, role });
          setBusy(false);
          setError(null);
          if (r.kind === "invalid") {
            setErrors(r.errors);
            return;
          }
          if (r.kind === "already-on" || r.kind === "already-invited") {
            setErrors({
              email:
                r.kind === "already-on"
                  ? TEAM_WORDS.alreadyOn(r.first)
                  : TEAM_WORDS.alreadyInvited(r.first),
            });
            onSent(r);
            return;
          }
          setErrors({});
          if (r.kind === "sent") {
            onSent(r);
            onClose();
            return;
          }
          setError(OUTCOME_WORDS[r.kind] ?? TEAM_WORDS.failed);
        }}
      >
        <div className={form.field}>
          <label htmlFor="i-name" className={styles.label}>
            Name
          </label>
          <input
            id="i-name"
            className={`${form.input} ${styles.input}`}
            value={name}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby="i-name-error"
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError id="i-name-error" message={errors.name ?? null} />
        </div>
        <div className={form.field}>
          <label htmlFor="i-email" className={styles.label}>
            E-mail
          </label>
          <input
            id="i-email"
            type="email"
            className={`${form.input} ${styles.input}`}
            value={email}
            autoComplete="off"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby="i-email-error"
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError id="i-email-error" message={errors.email ?? null} />
        </div>
        <fieldset
          className={styles.pick}
          aria-invalid={errors.role ? true : undefined}
          aria-describedby="i-role-error"
        >
          <legend className={styles.label}>Access</legend>
          {(["helper", "owner"] as const).map((r) => (
            <label key={r} className={styles.choice}>
              <input
                type="radio"
                name="invite-role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
              />
              <span>
                <span className={styles.choiceName}>{ROLES[r].label}</span>
                <span className={styles.choiceLine}>{ROLES[r].short}</span>
              </span>
            </label>
          ))}
          <FieldError id="i-role-error" message={errors.role ?? null} />
        </fieldset>
        <p className={styles.note}>{TEAM_WORDS.inviteNote}</p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.buttons}>
          <Button type="submit" busy={busy} className={styles.save}>
            Send the invite
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Not now
          </Button>
        </div>
      </form>
    </Overlay>
  );
}
