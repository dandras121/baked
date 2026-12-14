import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";
import { MotionRoot } from "@/motion/motion-root";
import { DEFAULT_SHARE_IMAGE, HOME_TITLE, SITE_NAME } from "@/lib/seo";
import "@/styles/fonts.css";
import "@/styles/tokens.css";
import "@/styles/typography.css";
import "@/styles/base.css";
import "@/styles/responsive.css";
import "@/styles/interaction.css";
import "@/styles/mascot.css";
import "@/styles/ombre.css";
import "@/styles/page-entrance.css";
import "./globals.css";

/** The address of the live site; previews and development fall back to their own host (§10.12). */
export const SITE_URL =
  process.env.SITE_URL ||
  (process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

// Titles “{Page} — Baked by Linda” (§10.12); Home sets its own.
// Every other page shares the site's link preview with the hero photo; public pages set their own (src/lib/seo.ts).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    template: `%s — ${SITE_NAME}`,
    default: HOME_TITLE,
  },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "en_GB",
    images: [DEFAULT_SHARE_IMAGE],
  },
  twitter: { card: "summary_large_image", images: [DEFAULT_SHARE_IMAGE] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Before the first paint: html.js marks that scripts run (ANIM-06 hides the footer mascot only then).
// ANIM-04 first-load logic (A§7A): once per tab session the header mascot slides
// in. The class is removed when the slide ends, so a header mounted later in the visit does not replay it.
// The slide waits hidden (paused at its start) until the page has loaded, its fonts are in, the browser is idle
// and the tab is in view, and then until the browser has drawn five smooth frames in a row; so it neither runs
// unseen during the load nor stutters while the page is still being built (Bohoka 2026-12-11). Whatever
// happens, it plays at the latest 4 s after the page starts (or when the tab comes into view).
const MASCOT_INTRO = `(function(){document.documentElement.classList.add("js");try{if(!sessionStorage.getItem("bbl:mascot-seen")){sessionStorage.setItem("bbl:mascot-seen","1");var d=document.documentElement,w=window,D=document,on=0,loop=0,late=0,n=0,t0=0,go=function(){if(!on){on=1;d.classList.add("mascot-go")}},smooth=function(t){if(on)return;n=t0&&t-t0<34?n+1:0;t0=t;n>=5||late?go():requestAnimationFrame(smooth)},start=function(){if(on||loop)return;if(D.visibilityState==="hidden"){D.addEventListener("visibilitychange",start,{once:true});return}loop=1;requestAnimationFrame(smooth)},idle=function(){w.requestIdleCallback?w.requestIdleCallback(start,{timeout:800}):setTimeout(start,100)},ready=function(){(D.fonts&&D.fonts.ready||Promise.resolve()).then(idle,idle)};d.classList.add("mascot-intro");D.addEventListener("animationend",function e(v){if(v.animationName.indexOf("bbl-mascot-in")===0){d.classList.remove("mascot-intro","mascot-go");D.removeEventListener("animationend",e)}});setTimeout(function(){late=1;start()},4e3);D.readyState==="complete"?ready():w.addEventListener("load",ready,{once:true})}}catch(e){}})()`;

// iOS zooms the page in when a field under 16 px gets focus and leaves it zoomed, so the page looks cut off.
// On iOS only, maximum-scale=1 stops that focus zoom; iOS still lets the visitor pinch-zoom (it ignores the limit
// for pinching), so nothing is lost. Elsewhere the limit would block zooming (§10.13), so it is never set there. Next adds its own viewport tag again on the client, so every one is kept in step.
const IOS_FOCUS_ZOOM = `(function(){try{var n=navigator;if(/iPad|iPhone|iPod/.test(n.userAgent)||(n.platform==="MacIntel"&&n.maxTouchPoints>1)){var f=function(){document.querySelectorAll('meta[name="viewport"]').forEach(function(m){if(m.content.indexOf("maximum-scale")<0)m.content+=", maximum-scale=1"})};f();new MutationObserver(f).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["content"]})}}catch(e){}})()`;

// A page left open while a new version went live can ask for a part of the old version that is gone; then
// nothing on it reacts (no menu, no search). When a script part fails to load, the page reloads once to fetch the
// new version (at most once a minute, so a real outage never loops). Bohoka 2026-11-04.
const STALE_RELOAD = `(function(){try{var R="bbl:stale-reload",g=function(){try{var t=+sessionStorage.getItem(R)||0;if(Date.now()-t<6e4)return;sessionStorage.setItem(R,String(Date.now()))}catch(e){}location.reload()},m=/ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed|Failed to load chunk/i;window.addEventListener("error",function(e){var s=e.target;if(s&&s.tagName==="SCRIPT"&&(s.src||"").indexOf("/_next/")>=0)g();else if(e.message&&m.test(e.message))g()},true);window.addEventListener("unhandledrejection",function(e){var r=e.reason;if(r&&m.test((r.name||"")+" "+(r.message||"")))g()})}catch(e){}})()`;

// A tap on a button before its code was ready did nothing (the menu, Add to your order: Bohoka 2026-12-11).
// While a pressed button (or a form sent with Enter) has not been hydrated by React yet, the press is held —
// neither the browser nor React sees it — and played once as soon as that button is ready. Links work without
// the code and are left alone. After 15 s without the code the browser is left to act on its own (a form then
// posts as it does without JavaScript).
const EARLY_PRESS = `(function(){try{var D=document,held=null,ready=function(el){var k=Object.keys(el);for(var i=0;i<k.length;i++)if(k[i].indexOf("__reactProps")===0)return true;return false},late=function(){return performance.now()>15e3},play=function(){var h=held;if(!h)return;if(!h.at.isConnected||late()){held=null;return}if(!ready(h.at)){setTimeout(play,50);return}held=null;if(h.form)h.form.requestSubmit(h.sub&&h.sub.isConnected?h.sub:null);else h.at.click()},hold=function(e,at,form,sub){if(late()||ready(at))return;e.preventDefault();e.stopImmediatePropagation();var first=!held;held={at:at,form:form,sub:sub};if(first)setTimeout(play,50)};D.addEventListener("click",function(e){var t=e.target,el=t&&t.closest&&t.closest("button,[role=button],input[type=submit],input[type=button]");if(!el||el.disabled)return;if(el.form&&el.type==="submit")hold(e,el.form,el.form,el);else hold(e,el,null,null)},true);D.addEventListener("submit",function(e){hold(e,e.target,e.target,e.submitter||null)},true)}catch(e){}})()`;

// Each inline script above runs in its own function, so their short names never meet (two shared one and
// broke each other; Bohoka 2026-12-11).

// The two faces almost every page shows first; the rest load when used.
const PRELOAD_FONTS = [
  "/fonts/quicksand-latin-wght-normal.woff2",
  "/fonts/fraunces-latin-normal.woff2",
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  for (const href of PRELOAD_FONTS) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
  return (
    // The inline script may add a class to <html> before React hydrates it.
    <html lang="en-GB" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MASCOT_INTRO }} />
        <script dangerouslySetInnerHTML={{ __html: EARLY_PRESS }} />
        <script dangerouslySetInnerHTML={{ __html: IOS_FOCUS_ZOOM }} />
        <script dangerouslySetInnerHTML={{ __html: STALE_RELOAD }} />
      </head>
      <body>
        {children}
        <MotionRoot />
      </body>
    </html>
  );
}
