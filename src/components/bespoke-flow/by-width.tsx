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

/** From 768 px the new flow (a phone on its side and narrower screens keep the old form; by-width.module.css). */
export function ByWidth({ flow, form }: { flow: ReactNode; form: ReactNode }) {
  return (
    <>
      <div className={styles.flow}>{flow}</div>
      <div className={styles.form}>{form}</div>
    </>
  );
}
