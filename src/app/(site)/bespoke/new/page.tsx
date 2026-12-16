import type { Metadata } from "next";
import { BespokeFlow } from "@/components/bespoke-flow/flow";

// The new bespoke enquiry while it is being built, slice by slice (Bohoka 2026-12-16; desktop first). It takes
// /bespoke's place once it can send (slice B8); till then it is kept out of search (DEVIATIONS 11.D-bespoke).
export const metadata: Metadata = {
  title: "Bespoke enquiry",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <BespokeFlow />;
}
