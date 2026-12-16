import type { Metadata } from "next";
import { PageShell, PageWidth } from "@/components/page-shell/page-shell";
import { MotionDemo } from "./motion-demo";
// (its “new version” switch: the step from here to Home opens like the public pages' whole-page loads)
import "@/styles/page-reveal.css";

export const metadata: Metadata = {
  title: "Interaction and motion — Baked by Linda",
};

export default function MotionPage() {
  return (
    <PageShell>
      <PageWidth>
        <MotionDemo />
      </PageWidth>
    </PageShell>
  );
}
