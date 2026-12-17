import { redirect } from "next/navigation";

// The new bespoke enquiry was built here slice by slice (Bohoka 2026-12-16); since slice B8b it is /bespoke itself
// on a desktop (answer 3A), so the old address leads there.
export default function Page() {
  redirect("/bespoke");
}
