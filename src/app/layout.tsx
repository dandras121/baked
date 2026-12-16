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
// Only a part that is really gone (the server answers 404 or 410 when asked again) reloads it, and never while the
// page is being left: Safari reports the loads that leaving a page cuts off as failed ones, and the reload then took
// the visitor back to the page they had just left instead of the one they asked for (Bohoka's video 2026-12-16).
const STALE_RELOAD = `(function(){try{var R="bbl:stale-reload",W=window,left=-1e9,now=function(){return performance.now()},leaving=function(){return now()-left<1e4},g=function(){if(leaving())return;try{var t=+sessionStorage.getItem(R)||0;if(Date.now()-t<6e4)return;sessionStorage.setItem(R,String(Date.now()))}catch(e){}location.reload()},c=function(u){if(leaving())return;if(!u){g();return}fetch(u,{method:"HEAD",cache:"no-store"}).then(function(r){if(r.status===404||r.status===410)g()},function(){})},m=/ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed|Failed to load chunk/i,k=function(t){var x=t.match(/\\/_next\\/[^\\s"'()]+/);return x?x[0]:null};if(W.navigation)navigation.addEventListener("navigate",function(e){if(!e.destination.sameDocument)left=now()});W.addEventListener("pagehide",function(){left=now()});W.addEventListener("pageshow",function(e){if(e.persisted)left=-1e9});W.addEventListener("error",function(e){var s=e.target;if(s&&s.tagName==="SCRIPT"&&(s.src||"").indexOf("/_next/")>=0)c(s.src);else if(e.message&&m.test(e.message))c(k(e.message))},true);W.addEventListener("unhandledrejection",function(e){var r=e.reason,t=r?(r.name||"")+" "+(r.message||""):"";if(m.test(t))c(k(t))})}catch(e){}})()`;

// A tap on a button before its code was ready did nothing (the menu, Add to your order: Bohoka 2026-12-11).
// While a pressed button (or a form sent with Enter) has not been hydrated by React yet, the press is held —
// neither the browser nor React sees it — and played once as soon as that button is ready. Links work without
// the code and are left alone. After 15 s without the code the browser is left to act on its own (a form then
// posts as it does without JavaScript).
const EARLY_PRESS = `(function(){try{var D=document,held=null,ready=function(el){var k=Object.keys(el);for(var i=0;i<k.length;i++)if(k[i].indexOf("__reactProps")===0)return true;return false},late=function(){return performance.now()>15e3},play=function(){var h=held;if(!h)return;if(!h.at.isConnected||late()){held=null;return}if(!ready(h.at)){setTimeout(play,50);return}held=null;if(h.form)h.form.requestSubmit(h.sub&&h.sub.isConnected?h.sub:null);else h.at.click()},hold=function(e,at,form,sub){if(late()||ready(at))return;e.preventDefault();e.stopImmediatePropagation();var first=!held;held={at:at,form:form,sub:sub};if(first)setTimeout(play,50)};D.addEventListener("click",function(e){var t=e.target,el=t&&t.closest&&t.closest("button,[role=button],input[type=submit],input[type=button]");if(!el||el.disabled)return;if(el.form&&el.type==="submit")hold(e,el.form,el.form,el);else hold(e,el,null,null)},true);D.addEventListener("submit",function(e){hold(e,e.target,e.target,e.submitter||null)},true)}catch(e){}})()`;

// A page change that loaded the whole page (src/motion/page-reveal.ts): before the new page's first frame, the note
// the old page left says how it opens (rise, menu, card), and the browser's transition plays it (page-reveal.css). The
// first frame waits for the page's content (#page-end, the last part of the page shell), so the page that comes in is
// whole. Without a note (the old page was left before its code was ready) a step to another page rises. Else, or on
// a page without the rules (the admin), the transition is skipped: the page simply shows.
// A card's picture still on its way (the note's photo) goes on from where the old page shows it by now (that page
// kept drawing it on its way: Safari showed it jump back) to the cake page's picture, settling onto its exact place
// (360 ms at least when that is not where the way led); the real picture shows over it for the last 140 ms.
const PAGE_REVEAL = `(function(){try{var D=document,H=D.documentElement,K="bbl:page-reveal",n=null,C=/^\\/order\\/(when|details|pay)\\/?$/;try{n=JSON.parse(sessionStorage.getItem(K)||"null")}catch(e){}if(n&&!(n.v===1&&Date.now()-n.t<1e4&&n.to===location.pathname))n=null;if(n){var l=D.createElement("link");l.rel="expect";l.href="#page-end";l.setAttribute("blocking","render");D.head.appendChild(l);if(n.cookie)H.setAttribute("data-steady-cookie","");if(n.order)H.setAttribute("data-steady-order","")}addEventListener("pagereveal",function(e){try{sessionStorage.removeItem(K)}catch(x){}var v=e.viewTransition;if(!v)return;var k=n&&n.kind,a=window.navigation&&navigation.activation,t=a&&a.navigationType,f=null,m=null;if(!k&&a&&a.from&&a.from.url&&(t==="push"||t==="replace")){try{f=new URL(a.from.url)}catch(x){}if(f&&f.origin===location.origin&&f.pathname!==location.pathname&&!(C.test(f.pathname)&&C.test(location.pathname)))k="rise"}if(!k||!getComputedStyle(H).getPropertyValue("--bbl-page-reveal")){v.skipTransition();return}H.setAttribute("data-page-reveal",k);if(k==="card"){var c=D.querySelectorAll("[data-card-landing]");for(var i=0;i<c.length;i++)if(c[i].getClientRects().length){m=c[i];m.style.viewTransitionName="bbl-card-photo";break}}if(n&&n.arrow){var r=D.querySelector("[data-menu-button] svg");if(r)r.animate(n.arrow.keyframes,{duration:n.arrow.duration,delay:n.arrow.delay||0,easing:"linear"})}v.ready.then(function(){(n&&n.tracks||[]).forEach(function(q){H.animate(q.keyframes,{duration:q.duration,delay:q.delay||0,easing:"linear",fill:"both",pseudoElement:q.pseudo})});var p=n&&n.photo,B=p&&p.boxes;if(m&&B&&B.length){var N=B.length-1,L=B[N],R=m.getBoundingClientRect(),T=performance.timeOrigin?performance.timeOrigin+performance.now():Date.now(),g=Math.min(p.ms,Math.max(0,T-p.zero)),w=p.ms-g,c=[R.left-L[0],R.top-L[1],R.width-L[2],R.height-L[3]],u=Math.max(Math.abs(c[0]),Math.abs(c[1]),Math.abs(c[2]),Math.abs(c[3]))>.5?Math.max(w,360):w;if(u>=1){var F=[],M=Math.max(2,Math.ceil(u*.06));for(var j=0;j<=M;j++){var s=j/M,x=p.ms?(g+s*w)/p.ms*N:N,b=Math.min(N,Math.floor(x)),z=x-b,A=B[b],Z=B[Math.min(N,b+1)],h=s*s*(3-2*s),V=[0,1,2,3].map(function(i){return A[i]+(Z[i]-A[i])*z+c[i]*h});F.push({offset:s,transform:"translate("+V[0]+"px,"+V[1]+"px)",width:V[2]+"px",height:V[3]+"px"})}H.animate(F,{duration:u,easing:"linear",fill:"both",pseudoElement:"::view-transition-group(bbl-card-photo)"});H.animate([{opacity:0},{opacity:1}],{duration:140,delay:Math.max(0,u-140),easing:"linear",fill:"both",pseudoElement:"::view-transition-new(bbl-card-photo)"})}}},function(){});v.finished.then(function(){},function(){}).then(function(){H.removeAttribute("data-page-reveal");if(m)m.style.viewTransitionName=""})})}catch(e){}})()`;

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
        <script dangerouslySetInnerHTML={{ __html: PAGE_REVEAL }} />
      </head>
      <body>
        {children}
        <MotionRoot />
      </body>
    </html>
  );
}
