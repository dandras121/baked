import type { ReactNode } from "react";
import type { Block, Inline, LegalSection } from "@/lib/legal";
import { CookieSettingsLink } from "./cookie-settings-link";
import { OnThisPage } from "./on-this-page";
import styles from "./legal.module.css";

/** Text with **bold** and links (legal pages, FAQ answers §9.12); links in the accent colour, underlined. */
export function renderInline(parts: Inline[]): ReactNode[] {
  return parts.map((p, i) => {
    if (p.kind === "bold") return <strong key={i}>{p.text}</strong>;
    if (p.kind === "text") return p.text;
    if (p.href === "#cookie-preferences")
      return <CookieSettingsLink key={i}>{p.text}</CookieSettingsLink>;
    const external = /^https?:/.test(p.href);
    return (
      <a
        key={i}
        href={p.href}
        className={styles.inlineLink}
        {...(external ? { target: "_blank", rel: "noopener" } : {})}
      >
        {p.text}
        {external && (
          <span className="visually-hidden"> (opens in a new tab)</span>
        )}
      </a>
    );
  });
}

function renderBlock(b: Block, i: number) {
  if (b.kind === "p")
    return (
      <p key={i} className={styles.paragraph}>
        {renderInline(b.inline)}
      </p>
    );
  if (b.kind === "h3")
    return (
      <h3 key={i} id={b.id} className={styles.subheading}>
        {renderInline(b.inline)}
      </h3>
    );
  const List = b.kind;
  return (
    <List key={i} className={styles.list}>
      {b.items.map((item, j) => (
        <li key={j}>{renderInline(item)}</li>
      ))}
    </List>
  );
}

/**
 * A legal page (§4.5; Terms 664:4192 / phone 844:7228, the others alike): title, intro, last updated, “On this
 * page” and the numbered sections, then “Questions? Email … or call …” from Settings. In the site's newer look
 * since 2026-12-15 (legal.module.css): each section a row, its title beside its text from the tablet up.
 */
export function LegalPage({
  title,
  intro,
  updated,
  sections,
  email,
  phone,
  extra,
}: {
  title: string;
  intro: string;
  updated: string;
  sections: LegalSection[];
  email: string | null;
  phone: string | null;
  /** A last section that is not saved text (the Complaints procedure form, §7.5), numbered after the others. */
  extra?: { id: string; heading: string; content: React.ReactNode };
}) {
  const extraNumber = sections.length + 1;
  return (
    <article className={styles.page}>
      <header>
        <h1 className={styles.title}>{title}</h1>
        <div className={styles.lead}>
          <p className={styles.intro}>{intro}</p>
          <p className={styles.updated}>Last updated {updated}</p>
        </div>
      </header>
      <div className={styles.body}>
        <OnThisPage
          items={[
            ...sections.map((s) => ({
              id: s.id,
              label: `${s.number} · ${s.heading}`,
            })),
            ...(extra
              ? [{ id: extra.id, label: `${extraNumber} · ${extra.heading}` }]
              : []),
          ]}
        />
        <div className={styles.sections}>
          {sections.map((s) => (
            <section
              key={s.id}
              className={styles.section}
              aria-labelledby={s.id}
            >
              <h2 id={s.id} className={styles.heading} tabIndex={-1}>
                {s.number} · {s.heading}
              </h2>
              <div className={styles.text}>{s.blocks.map(renderBlock)}</div>
            </section>
          ))}
          {extra && (
            <section className={styles.section} aria-labelledby={extra.id}>
              <h2 id={extra.id} className={styles.heading} tabIndex={-1}>
                {extraNumber} · {extra.heading}
              </h2>
              <div className={styles.text}>{extra.content}</div>
            </section>
          )}
        </div>
        {email && phone && (
          <p className={styles.questions}>
            Questions? Email{" "}
            <a href={`mailto:${email}`} className={styles.inlineLink}>
              {email}
            </a>{" "}
            or call{" "}
            <a
              href={`tel:${phone.replace(/\s/g, "")}`}
              className={styles.inlineLink}
            >
              {phone}
            </a>
            .
          </p>
        )}
      </div>
    </article>
  );
}
