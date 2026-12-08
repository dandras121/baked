// Export this customer’s data (§9.17, §10.10): everything held for one e-mail address — orders, enquiries,
// complaints, website messages, consents and the e-mail log — as customer.json + orders.csv + the pictures, in one ZIP
// that Linda sends to the customer. The customer is everyone with that address (§9.10). Logged without the address.
import { allergyShown } from "@/lib/retention";
import { asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { ordersCsv } from "@/lib/admin/orders-csv";
import { fileStore } from "@/lib/storage";
import { zip, type ZipEntry } from "@/lib/zip";
import type { connect } from "./client";
import { emailHash, normalEmail } from "./consent-repo";
import { csvOrders } from "./orders-list-repo";
import {
  adminLog,
  complaints,
  consentEvents,
  contactMessages,
  enquiries,
  mailSends,
  orderHistory,
  orderMessages,
  orders,
  uploads,
} from "./schema";

type Db = ReturnType<typeof connect>["db"];

/** Where the export was started from: the e-mail address is looked up there, never put in a URL. */
export type CustomerFrom =
  { order: string } | { enquiry: string } | { complaint: string };

/** The e-mail address of the record (null when it has none, or no such record). */
export async function customerEmail(db: Db, from: CustomerFrom) {
  const [row] =
    "order" in from
      ? await db
          .select({ email: orders.email })
          .from(orders)
          .where(eq(orders.number, from.order))
      : "enquiry" in from
        ? await db
            .select({ email: enquiries.email })
            .from(enquiries)
            .where(eq(enquiries.reference, from.enquiry))
        : await db
            .select({ email: complaints.email })
            .from(complaints)
            .where(eq(complaints.reference, from.complaint));
  const email = row?.email?.trim();
  return email ? normalEmail(email) : null;
}

/** The column holds this address, whatever its case and spaces (§10.10 “Customer”). */
export const same = (column: AnyPgColumn, email: string): SQL =>
  sql`lower(trim(${column})) = ${email}`;

const jpg = (name: string) => name.replace(/\.[^./]+$/, "") + ".jpg";

/** Everything held for one address: the JSON, the CSV rows and the pictures to put in the ZIP. */
export async function customerData(db: Db, address: string) {
  const email = normalEmail(address);
  const [orderRows, enquiryRows, complaintRows, messages, events, mails] =
    await Promise.all([
      db
        .select()
        .from(orders)
        .where(same(orders.email, email))
        .orderBy(asc(orders.confirmedAt)),
      db
        .select()
        .from(enquiries)
        .where(same(enquiries.email, email))
        .orderBy(asc(enquiries.createdAt)),
      db
        .select()
        .from(complaints)
        .where(same(complaints.email, email))
        .orderBy(asc(complaints.createdAt)),
      db
        .select()
        .from(contactMessages)
        .where(same(contactMessages.email, email))
        .orderBy(asc(contactMessages.createdAt)),
      db
        .select()
        .from(consentEvents)
        .where(eq(consentEvents.emailHash, emailHash(email)))
        .orderBy(asc(consentEvents.at)),
      db
        .select()
        .from(mailSends)
        .where(same(mailSends.to, email))
        .orderBy(asc(mailSends.createdAt)),
    ]);
  const orderIds = orderRows.map((o) => o.id);
  const enquiryIds = enquiryRows.map((e) => e.id);
  const complaintIds = complaintRows.map((c) => c.id);
  const none = sql`false`;
  const [csv, orderNotes, history, pictures] = await Promise.all([
    csvOrders(db, orderRows),
    orderIds.length
      ? db
          .select()
          .from(orderMessages)
          .where(inArray(orderMessages.orderId, orderIds))
          .orderBy(asc(orderMessages.createdAt))
      : [],
    orderIds.length
      ? db
          .select()
          .from(orderHistory)
          .where(inArray(orderHistory.orderId, orderIds))
          .orderBy(asc(orderHistory.at), asc(orderHistory.id))
      : [],
    db
      .select()
      .from(uploads)
      .where(
        sql`${orderIds.length ? inArray(uploads.orderId, orderIds) : none}
          or ${enquiryIds.length ? inArray(uploads.enquiryId, enquiryIds) : none}
          or ${complaintIds.length ? inArray(uploads.complaintId, complaintIds) : none}`,
      )
      .orderBy(asc(uploads.createdAt)),
  ]);

  const numberOf = new Map(orderRows.map((o) => [o.id, o.number]));
  // An enquiry turned into an order, or a complaint matched to one, can point at an order under another address.
  const other = [...enquiryRows, ...complaintRows]
    .map((r) => r.orderId)
    .filter((id): id is number => id !== null && !numberOf.has(id));
  if (other.length)
    for (const r of await db
      .select({ id: orders.id, number: orders.number })
      .from(orders)
      .where(inArray(orders.id, other)))
      numberOf.set(r.id, r.number);

  // Each picture under the record it belongs to: pictures/BBL-2026-E-0312/cake.jpg.
  const owner = (p: (typeof pictures)[number]) =>
    p.orderId
      ? numberOf.get(p.orderId)!
      : p.enquiryId
        ? enquiryRows.find((e) => e.id === p.enquiryId)!.reference
        : complaintRows.find((c) => c.id === p.complaintId)!.reference;
  const files = pictures.map((p) => ({
    path: `pictures/${owner(p)}/${jpg(p.name)}`,
    key: p.fileKey,
    owner: owner(p),
  }));
  const picturesOf = (ref: string) =>
    files.filter((f) => f.owner === ref).map((f) => f.path);

  const json = {
    email,
    orders: orderRows.map((o, i) => ({
      number: o.number,
      status: o.status,
      placedAt: o.confirmedAt,
      date: String(o.date),
      handover: o.handover,
      deliveryWindow: o.deliveryWindow,
      collectionTime: o.collectionTime,
      name: o.customerName,
      phone: o.phoneE164 ?? o.phone,
      address: o.address,
      town: o.town,
      postcode: o.postcode,
      cakeFor: o.cakeFor,
      allergyNote: allergyShown(o),
      cakes: csv[i].lines.map((l) => ({
        name: l.name,
        size: l.sizeLine,
        flavour: l.flavour || null,
        options: l.options || null,
        inscription: l.message,
        allergens: l.allergenText,
        pricePence: l.pricePence,
      })),
      money: csv[i].money,
      cancelledAt: o.cancelledAt,
      handedOverAt: o.handedOverAt,
      consents: o.consents,
      messages: orderNotes
        .filter((m) => m.orderId === o.id)
        .map((m) => ({ at: m.createdAt, text: m.body })),
      history: history
        .filter((h) => h.orderId === o.id)
        .map((h) => ({ at: h.at, by: h.byName, what: h.what })),
      pictures: picturesOf(o.number),
    })),
    enquiries: enquiryRows.map((e) => ({
      reference: e.reference,
      status: e.status,
      sentAt: e.createdAt,
      name: e.name,
      phone: e.phone,
      callMe: e.callMe,
      answers: e.answers,
      inspiredBy: e.inspiredCaption,
      order: e.orderId ? (numberOf.get(e.orderId) ?? null) : null,
      pictures: picturesOf(e.reference),
    })),
    complaints: complaintRows.map((c) => ({
      reference: c.reference,
      sentAt: c.createdAt,
      name: c.name,
      orderNumber: c.orderNumber,
      whatsWrong: c.body,
      whatWouldHelp: c.wanted,
      pictures: picturesOf(c.reference),
    })),
    websiteMessages: messages.map((m) => ({
      sentAt: m.createdAt,
      name: m.name,
      phone: m.phone,
      message: m.message,
      page: m.page,
    })),
    consents: {
      atOrders: orderRows.map((o) => ({
        order: o.number,
        yearlyEmail: o.marketingOptIn,
        at: o.confirmedAt,
      })),
      changes: events.map((e) => ({
        list: e.list,
        kind: e.kind,
        reason: e.reason,
        wording: e.wording,
        at: e.at,
      })),
    },
    emails: mails.map((m) => ({
      template: m.template,
      subject: m.subject,
      status: m.status,
      askedAt: m.createdAt,
      sentAt: m.sentAt,
      deliveredAt: m.deliveredAt,
      bounce: m.bounce,
    })),
  };
  return { json, csv, files };
}

/** “bakedbylinda-customer-data-2026-12-05.zip” — the day is London's. */
export const customerZipName = (today: string) =>
  `bakedbylinda-customer-data-${today}.zip`;

/** The ZIP for the record's customer, logged (“Exported the customer data of BBL-2026-0147”); null without an address. */
export async function exportCustomerData(
  db: Db,
  from: CustomerFrom,
  by: { name: string },
  now = new Date(),
) {
  const email = await customerEmail(db, from);
  if (!email) return null;
  const data = await customerData(db, email);
  const store = fileStore(db);
  const entries: ZipEntry[] = [
    {
      name: "customer.json",
      data: JSON.stringify(
        { exportedAt: now.toISOString(), ...data.json },
        null,
        2,
      ),
    },
    { name: "orders.csv", data: ordersCsv(data.csv) },
  ];
  for (const f of data.files) {
    const bytes = await store.get(f.key);
    if (bytes) entries.push({ name: f.path, data: bytes });
  }
  const ref = Object.values(from)[0] as string;
  await db.insert(adminLog).values({
    at: now,
    byName: by.name,
    area: "customers",
    what: `Exported the customer data of ${ref}`,
  });
  return zip(entries, now);
}
