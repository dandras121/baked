import { ExportCustomer } from "@/components/admin/customer-data/export-customer";
import styles from "./complaints.module.css";

/**
 * Customer data on Enquiry detail (§9.10, §9.17; 1801:13272): the customer is everyone with this e-mail address.
 * Export this customer’s data now; Delete this customer joins it in 9.9c. Shown only when the enquiry has an e-mail.
 */
export function CustomerDataCard({
  reference,
  name,
}: {
  reference: string;
  name: string;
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
      <p className={styles.intro}>
        The customer is everyone with this e-mail address: enquiries, orders and
        complaints.
      </p>
      <div className={styles.dataButtons}>
        <ExportCustomer from={{ enquiry: reference }} variant="solid" />
      </div>
    </section>
  );
}
