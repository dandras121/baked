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

/** The flow on every screen (the phone's drawing came 2026-12-17; by-width.module.css). */
export function ByWidth({ flow }: { flow: ReactNode }) {
  return (
    <div className={styles.flow} data-bespoke-flow>
      {flow}
    </div>
  );
}
