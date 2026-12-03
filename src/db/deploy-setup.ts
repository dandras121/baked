// Runs before every hosted build (vercel.json): creates or updates the tables and adds the starting
// Settings once. Nothing happens where no DATABASE_URL is configured. It never re-seeds: Settings saved
// in the admin and every order stay as they are.
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { INITIAL_SETTINGS } from "@/lib/settings";
import { connect, databaseUrl } from "./client";
import { googleReviews } from "./schema";
import { ensureSampleComplaints } from "./complaints-admin-repo";
import { ensureSampleEnquiries } from "./enquiries-admin-repo";
import { ensureFaq } from "./faq-repo";
import { ensureSampleGallery } from "./gallery-repo";
import { ensureFirstOwner } from "./team-repo";
import { ensureLegalPages } from "./legal-repo";
import {
  ensureSampleCardVideos,
  ensureSampleCatalogue,
  ensureSampleMedia,
  replaceOldSamples,
} from "./cake-repo";
import { importSampleReviews } from "./seed";
import { ensureSettings, fillEmptyFacebook } from "./settings-repo";

async function main() {
  if (!databaseUrl()) {
    console.log(
      "deploy-setup: no database address (DATABASE_URL / POSTGRES_URL), skipped",
    );
    return;
  }
  const { db, close } = connect();
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    const added = await ensureSettings(db, INITIAL_SETTINGS);
    if (await fillEmptyFacebook(db, INITIAL_SETTINGS.facebook))
      console.log("deploy-setup: the Facebook page added to Settings");
    // The starting FAQ (§4.4) on every site, once; afterwards Linda's edits are kept.
    if (await ensureFaq(db)) console.log("deploy-setup: starting FAQ added");
    // The starting legal pages (§4.5) on every site, once per page; saved revisions are kept.
    // The first Owner (§9.15), once, while the team is empty.
    if (await ensureFirstOwner(db))
      console.log("deploy-setup: first Owner added");
    const legal = await ensureLegalPages(db);
    if (legal) console.log(`deploy-setup: ${legal} starting legal pages added`);
    // Previews only: the sample catalogue (missing cakes added), so the Home row can be checked.
    // Never on the live site (launch: production gets its own database, PROGRESS “Later”).
    if (process.env.VERCEL_ENV === "preview") {
      if (await replaceOldSamples(db))
        console.log("deploy-setup: old preview sample cakes replaced");
      const cakes = await ensureSampleCatalogue(db);
      if (cakes)
        console.log(`deploy-setup: ${cakes} preview sample cakes added`);
      if (await ensureSampleCardVideos(db))
        console.log("deploy-setup: preview sample card videos added");
      if (await ensureSampleMedia(db))
        console.log("deploy-setup: preview sample cake media added");
      if (await ensureSampleGallery(db))
        console.log("deploy-setup: preview sample gallery added");
      if (await ensureSampleEnquiries(db))
        console.log("deploy-setup: preview sample enquiries added");
      if (await ensureSampleComplaints(db))
        console.log("deploy-setup: preview sample complaints added");
      const [review] = await db
        .select({ id: googleReviews.id })
        .from(googleReviews)
        .limit(1);
      if (!review) {
        await importSampleReviews(db);
        console.log("deploy-setup: preview sample reviews added");
      }
    }
    console.log(
      added
        ? "deploy-setup: tables ready, starting Settings added"
        : "deploy-setup: tables ready, Settings kept",
    );
  } finally {
    await close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
