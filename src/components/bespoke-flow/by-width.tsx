import type { ReactNode } from "react";
import { sendFlowEnquiry } from "@/app/(site)/bespoke/actions";
import { allergenLabel } from "@/lib/cakes";
import { INITIAL_SETTINGS, type Settings } from "@/lib/settings";
import { blobMode } from "@/lib/storage";
import { BespokeFlow } from "./flow";
import styles from "./by-width.module.css";

/** The new flow with what it reads from Settings (§11.1): the lead time, the kitchen, the town and delivery. */
export function NewBespoke({ settings }: { settings: Settings | null }) {
  return (
    <BespokeFlow
      leadWeeks={settings?.bespokeLeadTimeWeeks ?? 3}
      kitchen={(settings?.kitchenHandles ?? []).map((a) =>
        allergenLabel(a, { allergens: [] }),
      )}
      where={{
        town: settings?.town ?? INITIAL_SETTINGS.town,
        deliveryArea: settings?.deliveryArea ?? INITIAL_SETTINGS.deliveryArea,
        districts:
          settings?.postcodeDistricts ?? INITIAL_SETTINGS.postcodeDistricts,
        chargePence:
          settings?.deliveryChargePence ?? INITIAL_SETTINGS.deliveryChargePence,
        minimumPence:
          settings?.bespokeMinimumPence ?? INITIAL_SETTINGS.bespokeMinimumPence,
      }}
      direct={blobMode()}
      send={sendFlowEnquiry}
    />
  );
}

/** From 1120 px the new flow, below it the old form (answer 3A). */
export function ByWidth({ flow, form }: { flow: ReactNode; form: ReactNode }) {
  return (
    <>
      <div className={styles.flow}>{flow}</div>
      <div className={styles.form}>{form}</div>
    </>
  );
}
