import { SITE_NAME } from "@/lib/seo";

/**
 * The tab never reads empty. A client navigation can leave the head without a title for a while: Next streams the
 * new page's title after the page, and during the entrance's view transition React shows it only when the rise
 * ends; a page sent to its own address again (a form's answer, say) has none for a moment between React taking the
 * old title out and putting the new one in. While the head has no title with text, the site's name stands there.
 * React inserts its title before any other (react-dom mountHoistable), so the real one wins at once and this one
 * goes. It is watched for as long as the page shell is shown, and `look` checks it at once (as a new page is put
 * in: before anything else can see the head without one). `stop` ends it.
 */
export function keepTitle(doc: Document = document): {
  look: () => void;
  stop: () => void;
} {
  let held: HTMLTitleElement | null = null;
  const look = () => {
    const own = [...doc.head.querySelectorAll("title:not([data-held])")].some(
      (t) => t.textContent?.trim(),
    );
    if (own) {
      held?.remove();
      held = null;
    } else if (!held?.isConnected) {
      held = doc.createElement("title");
      held.dataset.held = "";
      held.textContent = SITE_NAME;
      doc.head.append(held);
    }
  };
  const watch = new MutationObserver(look);
  watch.observe(doc.head, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  look();
  return {
    look,
    stop: () => {
      watch.disconnect();
      held?.remove();
      held = null;
    },
  };
}
