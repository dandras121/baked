import type { ReactNode } from "react";
import { EntranceFrame } from "@/components/page-shell/entrance-frame";

// Every public page sits in its own entrance frame (the page entrance, page-entrance.ts).
export default function Template({ children }: { children: ReactNode }) {
  return <EntranceFrame>{children}</EntranceFrame>;
}
