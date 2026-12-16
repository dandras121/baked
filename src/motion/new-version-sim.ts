// For checking page-reveal.ts by hand (/dev/motion; the developer pages never exist on the live site): while it is on,
// in this tab, every page change acts as if a new version of the site had gone live since the page loaded — the
// page's content comes back marked as another version's, so the whole new page loads, as it does for a page left
// open over a deployment. Nothing else changes.

export const NEW_VERSION_SIM = "bbl:dev-new-version";

export function newVersionSimOn(): boolean {
  try {
    return sessionStorage.getItem(NEW_VERSION_SIM) === "1";
  } catch {
    return false;
  }
}

let installed = false;

/** Wraps fetch once: while the switch is on, the page content's answers say they come from another version. */
export function installNewVersionSim() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await real(input, init);
    const asked = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    if (asked.get("rsc") !== "1" || !newVersionSimOn()) return res;
    const headers = new Headers(res.headers);
    headers.set("x-nextjs-deployment-id", "a-newer-version");
    const marked = new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
    Object.defineProperties(marked, {
      url: { value: res.url },
      redirected: { value: res.redirected },
    });
    return marked;
  };
}

/** Turns the switch on or off (in this tab). */
export function setNewVersionSim(on: boolean) {
  try {
    if (on) sessionStorage.setItem(NEW_VERSION_SIM, "1");
    else sessionStorage.removeItem(NEW_VERSION_SIM);
  } catch {
    // (no switch without storage)
  }
  if (on) installNewVersionSim();
}
