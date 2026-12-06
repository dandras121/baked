import { DeleteCustomer } from "@/components/admin/customer-data/delete-customer";
import { ExportCustomer } from "@/components/admin/customer-data/export-customer";
import styles from "./complaints.module.css";

/**
 * Customer data on Enquiry detail (§9.10, §9.17; 1801:13272): the customer is everyone with this e-mail address.
 * Export this customer’s data · Delete this customer; an enquiry without an e-mail address offers Delete this enquiry
 * instead.
 */
export function CustomerDataCard({
  reference,
  name,
  hasEmail,
  blocked,
}: {
  reference: string;
  name: string;
  hasEmail: boolean;
  /** Why Delete this customer is not offered yet, or null. */
  blocked: string | null;
}) {
  return (
    <section
      className={`${styles.card} ${styles.dataCard}`}
      aria-labelledby="customer-data-h"
    >
      <p className={styles.eyebrow}>
        Enquiry {reference} · {name}
      </p>
      <h2 id="customer-data-h" className={styles.title}>
        Customer data
      </h2>
      {hasEmail && (
        <p className={styles.intro}>
          The customer is everyone with this e-mail address: enquiries, orders
          and complaints.
        </p>
      )}
      <div className={styles.dataButtons}>
        {hasEmail && (
          <ExportCustomer from={{ enquiry: reference }} variant="solid" />
        )}
        <DeleteCustomer
          from={{ enquiry: reference }}
          name={name}
          blocked={hasEmail ? blocked : null}
          enquiryOnly={!hasEmail}
          after="/admin/enquiries"
        />
      </div>
    </section>
  );
}
