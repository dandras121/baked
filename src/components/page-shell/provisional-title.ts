import { SITE_NAME } from "@/lib/seo";

/**
 * While a client navigation waits for the new page's title (Next streams the head after the page; during the
 * entrance's view transition React shows it only when the rise ends), the tab would read empty. This puts the
 * site's name there until the page's own title arrives. React inserts its title before any other (react-dom
 * mountHoistable), so the real one wins at once; this one then removes itself. Returns a cleanup.
 */
export function holdTitle(doc: Document = document): () => void {
  if (doc.title.trim()) return () => {};
  const held = doc.createElement("title");
  held.dataset.held = "";
  held.textContent = SITE_NAME;
  doc.head.append(held);
  const watch = new MutationObserver(() => {
    if (doc.querySelector("head > title:not([data-held])")) done();
  });
  const off = window.setTimeout(() => done(), 5000);
  function done() {
    watch.disconnect();
    window.clearTimeout(off);
    held.remove();
  }
  watch.observe(doc.head, { childList: true });
  return done;
}
