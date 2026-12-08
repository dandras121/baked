import { logError } from "@/lib/log";
import { fromThisSite, NOT_FROM_THIS_SITE } from "@/lib/same-origin";
import { NextResponse } from "next/server";
import { connect, databaseUrl } from "@/db/client";
import { memberForSave } from "@/lib/admin/session";
import { handleMedia, kindOf, maxBytes, tooBig } from "./handle";

/** A video is converted after the answer, within this function's time (§9.13). */
export const maxDuration = 300;

const NO_STORE = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
};

/**
 * POST /api/cake-media (§9.13, Owner): one photo sent through the site, when no Blob store is connected (on Vercel this
 * way is limited to 4.5 MB a request). multipart: file, cakeId, kind (photo · video · cover · card · page), mediaId (for a cover), slot (for a page photo).
 * → { media } · { poster } · { words }.
 */
export async function POST(req: Request) {
  if (!fromThisSite(req)) return NOT_FROM_THIS_SITE();
  if (!databaseUrl())
    return NextResponse.json(
      { words: "Nothing was added — please try again." },
      { status: 503 },
    );
  if (!(await memberForSave("owner")))
    return NextResponse.json(
      { words: "You are signed out — sign in again. Nothing was added." },
      { status: 401, headers: NO_STORE },
    );
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { words: "Nothing was added — please try again." },
      { status: 400, headers: NO_STORE },
    );
  }
  const file = form.get("file");
  const cakeId = Number(form.get("cakeId"));
  const slot = String(form.get("slot") ?? "");
  const kind = kindOf(form.get("kind"));
  if (
    !(file instanceof File) ||
    (kind === "page" ? !slot : kind !== "gallery" && !Number.isInteger(cakeId))
  )
    return NextResponse.json(
      { words: "Nothing was added — please try again." },
      { status: 400, headers: NO_STORE },
    );
  if (file.size > maxBytes(kind))
    return NextResponse.json(
      { words: tooBig(kind, file.size) },
      { status: 413, headers: NO_STORE },
    );
  const { db, close } = connect();
  try {
    const r = await handleMedia(db, {
      cakeId,
      kind,
      mediaId: Number(form.get("mediaId")),
      slot,
      data: Buffer.from(await file.arrayBuffer()),
    });
    return NextResponse.json(r, {
      status: r.words ? 400 : 200,
      headers: NO_STORE,
    });
  } catch (e) {
    logError("cake media", e);
    return NextResponse.json(
      { words: "Nothing was added — please try again." },
      { status: 500, headers: NO_STORE },
    );
  } finally {
    await close();
  }
}
