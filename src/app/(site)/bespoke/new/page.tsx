import type { Metadata } from "next";
import { BespokeFlow } from "@/components/bespoke-flow/flow";
import { getSiteSettings } from "@/db/site-settings";
import { allergenLabel } from "@/lib/cakes";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { blobMode } from "@/lib/storage";

// The new bespoke enquiry while it is being built, slice by slice (Bohoka 2026-12-16; desktop first). It takes
// /bespoke's place once it can send (slice B8); till then it is kept out of search (DEVIATIONS 11.D-bespoke).
export const metadata: Metadata = {
  title: "Bespoke enquiry",
  robots: { index: false, follow: false },
};

export default async function Page() {
  const settings = await getSiteSettings();
  // The bespoke lead time (Settings, §11.1) words the calm date line on step 2's calendar; what the kitchen also
  // handles words step 4's line under the allergens.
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
    />
  );
}
