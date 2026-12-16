# Progress — Baked by Linda build

Status: ☐ not started · ◐ in progress / waiting for Bohoka · ☑ accepted.
Branch per phase (`phase-00-foundations`, …), one commit per accepted slice, tag per accepted phase (`phase-00-done`).

## Phase 0 — Foundations

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 0.1 | Repository, tooling, logs | ☑ | 03beb53 | 2026-10-26 |
| 0.2 | Design tokens, fonts, base styles | ☑ | d76830a | 2026-10-26 |
| 0.3 | Layout, breakpoints, page shell skeleton | ☑ | 8f2d8ef | 2026-10-26 |
| 0.4 | Interaction and motion core | ☑ | fa41ed7 | 2026-10-26 |
| 0.5a | Base components: buttons, links, pills, fields, choices (split 2026-10-28) | ☑ | d8eba03 | 2026-10-28 |
| 0.5b | Base components: notices, dialog, bottom sheet | ☑ | c0813bc | 2026-10-28 |
| 0.5c | Base components: slider indicator, drop-down row | ☑ | 378ca3a | 2026-10-28 |
| 0.6 | Data layer, money, time, settings | ☑ | 1855bc6 | 2026-10-28 |

## Phase 1 — The shell on every public page

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 1.1 | Desktop header, navigation, sticky shadow | ☑ | fc152e1 | 2026-10-29 |
| 1.2 | Phone and tablet header, menu overlay | ☑ | 668f1b2, 9d269d8, 61980bc | 2026-10-30 |
| 1.3 | Header mascot | ☑ | c8312e6, 40cdb2e | 2026-10-30 |
| 1.4 | Footer and footer mascot | ☑ | 5971ac9, 53d85a0 | 2026-10-30 |
| 1.5 | Cookie bar, panel, consent | ☑ | 88a3dcd, aad7e8a | 2026-10-30 |
| 1.6 | 404, 500, SEO basics | ☑ | 801c21e | 2026-10-30 |

## Phase 2 — Content pages

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 2.1 | Home: hero and fixed sections | ☑ | ac869c7 | 2026-10-31 “mehet” |
| 2.2 | Home testimonials = Google reviews | ☑ | ac869c7 | 2026-10-31 “mehet” (row starts with the newest in the centre) |
| 2.3 | Home cake row and Special idea | ☑ | ac869c7 | 2026-10-31 “mehet” (ten cakes, indicator under the row) |
| 2.4 | About Linda | ☑ | f729564 | 2026-10-31 “mehet” |
| 2.5 | FAQ | ☑ | eca244d | 2026-10-31 “mehet tovább” |
| 2.6 | Legal pages and Allergen information | ☑ | 850e42e | 2026-10-31 “menj tovább” |
| 2.7 | Contact and Message sent | ☑ | 3297269 | 2026-10-31 “mehet” |
| 2.8a | Gallery: grid, Show the next, photo fade-in (split, CLAUDE.md §4.4) | ☑ | d5c0eb4 | 2026-10-31 “mehet” |
| 2.8b | Gallery lightbox (ANIM-14) | ☑ | a0a2973 | 2026-10-31 “mehet” |

## Phase 3 — Catalogue and cake page

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 3.1 | Cake data model | ✅ accepted 2026-10-31 | 3b4a451 | |
| 3.2 | The full range: grid, filters, pages | ✅ accepted 2026-10-31 | 64bf8e9 | |
| 3.3 | Search field and the result motion | ✅ accepted 2026-10-31 | e7e1751 | |
| 3.4a | Cake card open / close (ANIM-11) | ✅ accepted 2026-10-31 | 7e2c6a5 | |
| 3.4b | Card video | ✅ accepted 2026-10-31 | | |
| 3.5 | Cake page: media | ✅ accepted 2026-10-31 | ca16ef4 | |
| 3.6a | Cake page: sizes, options, price, allergens | ✅ accepted 2026-10-31 | 1f46868 | |
| 3.6b | Cake page: inscription, Add to your order, the draft, the 5-cake cap | ✅ accepted 2026-11-01 | c9682f6 | |
| 3.6c | Cake page: edit mode `?line=`, Save this cake, “Your order was cleared” | ✅ accepted 2026-11-01 | c52ad30 | |

## Phase 4 — Checkout (Stripe test mode)

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 4.1 | Draft, routing, stepper | ✅ accepted 2026-11-01 | 3a1fda8 | |
| 4.2a | Step 2: calendar, capacity, the 20-minute hold | ✅ accepted 2026-11-01 | eb90afe | |
| 4.2b | Step 2: delivery or collection, windows, postcode | ✅ accepted 2026-11-01 | | |
| 4.2c | “My order” floating button and panel (Bohoka 2026-11-01) | ✅ accepted 2026-11-04 | e266b29 | |
| 4.3 | Step 3: your details | ✅ accepted 2026-11-04 | e97175e | |
| 4.4a | Step 4: the review (order, handover, your details, BEFORE YOU PAY, Due today) | ✅ accepted 2026-11-04 | d66e298 | |
| 4.4b | Step 4: Stripe Express Checkout + card Payment Element, one PaymentIntent per draft | ✅ accepted 2026-11-04 | 1b565aa | |
| 4.5a | Payment outcomes on the page (decline, 3D Secure, processing, expired hold) | ✅ accepted 2026-11-04 | 816ae38 | |
| 4.5b | Stripe webhook and reconciliation | ✅ accepted 2026-11-06 | f6e7f1a | |
| 4.6a | The order made at confirmation: number, snapshot, capacity | ✅ accepted 2026-11-06 | b7cc3df | |
| 4.6b | Order confirmed page and the mascot (ANIM-25) | ✅ accepted 2026-11-06 | adc74fd | |
| 4.7 | ANIM-18 step change and the stepper (Bohoka 2026-11-06, 1A) | ✅ accepted 2026-11-06 | 9a32dd2 | |

## Phase 5 — E-mails

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 5.1 | The e-mail system | ✅ accepted 2026-11-07 | 55ec060 | |
| 5.2a | E-mail 1 · Order confirmed, with the legal PDFs | ✅ accepted 2026-11-07 | 97a2683 | |
| 5.2b | E-mails 2, 3, 3b, 4 and their morning jobs | ✅ accepted 2026-11-07 | 22354b8 | |
| 5.3 | E-mails 5, 6, 8, 12, 13, 15, 16, 17, 18 and unsubscribe | ✅ accepted 2026-11-07 | b31994d | |
| 5.4 | Linda’s and system e-mails | ✅ accepted 2026-11-07 | 7c90b73 | |

## Phase 6 — After ordering

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 6.1a | Status link: the second check, expired link (D / F) | ✅ accepted 2026-11-07 | bd5c39e | |
| 6.1b | The status page states A–E | ✅ accepted 2026-11-07 | fc7bfc6 | |
| 6.2a | Change your order: the page and the message | ✅ accepted 2026-11-07 | daa6098 | |
| 6.2b | Change your order: a smaller size, with the refund | ✅ accepted 2026-11-07 | 96eecd2 | |
| 6.2c | Change your order: a bigger size, with paying the difference | ✅ accepted 2026-11-07 | 754c9ef | |
| 6.2d | Change your order: options | ✅ accepted 2026-11-07 | 9fec722 | |
| 6.2e | Change your order: date and window | ✅ accepted 2026-11-07 | be7af7b | |
| 6.3 | Cancel your order | ✅ accepted 2026-11-07 | 03b86e0 | |
| 6.4 | Message Linda and Find my order | ✅ accepted 2026-11-07 | 27a45f7 | |
| 6.5a | Delivery day: Nobody was in — the attempts, e-mail 13, Collect | ✅ accepted 2026-11-08 | 56d412b | |
| 6.5b | Delivery day: Redeliver tomorrow — £15 | ✅ accepted 2026-11-08 (with the phase) | bf1cd83 | |
| 6.6 | Pay for your cake and Unsubscribe | ✅ accepted 2026-11-08 (with the phase) | 2cf8f3d | |

## Phase 7 — Bespoke and complaints

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 7.1a | Bespoke enquiry form (without pictures) | ✅ accepted 2026-11-08 | 72d6622 | |
| 7.1b | Bespoke pictures (also for complaints) | ✅ accepted 2026-11-19 | 20077c2 | |
| 7.2 | Enquiry sent and Your enquiry | ☐ | | |
| 7.3 | Complaints | ✅ accepted 2026-11-19 | 4e512da | |

## Phase 8 — Admin core (desktop layout from 1024 px, phone layout below; no public motion rules)

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 8.1 | Sign in, sessions, roles | ✅ accepted 2026-11-20 | da99920 | |
| 8.2 | Admin shell | ✅ accepted 2026-11-20 | 1ca0965 | |
| 8.3a | Today: rows, tiles, flags, Send a text | ✅ accepted 2026-11-20 | 2009dfc | |
| 8.3b | Today: Mark handed over, Nobody was in, Checked, history | ✅ accepted 2026-11-20 | c1a8476 | |
| 8.4a | Orders list: filters, search, paging | ✅ accepted 2026-11-20 | 96db8f3 | |
| 8.4b | Order detail: every block, Collection time, Today's actions, history | ✅ accepted 2026-11-21 | 40b3009 | |
| 8.4c | Cancel the order, the version check, sign in again on a save | ✅ accepted 2026-11-21 | bf31e53 | |
| 8.4d | Delivered after all, Record their choice | ✅ accepted 2026-11-21 | 1072b8b | |
| 8.5a | Money by hand, customer e-mails switch rules, bespoke e-mail 1 | ✅ accepted 2026-11-22 | ba2f401 | |
| 8.5b | Add an order: the form, the caps warnings, Save | ✅ accepted 2026-11-22 | 915ca9d | |
| 8.5c | Add a sketch or photo | ✅ accepted 2026-11-22 | 3c730a8 | |
| 8.6a | Change the order: the order's own fields | ✅ accepted 2026-11-23 | 48d8e95 | |
| 8.6b | Change the order: the cakes, money, waiting change with a payment link | ✅ accepted 2026-11-23 | 050d15c | |
| 8.6c | Add a cake · Remove | ✅ accepted 2026-11-23 | d3819cb | |
| 8.6d | Edit the order (manual) | ✅ accepted 2026-11-23 | cf3d2f6 | |
| 8.7a | Send a payment link | ✅ accepted 2026-11-23 | 69207da | |
| 8.7b | Record a payment · Remove · Record a refund given back | ✅ accepted 2026-11-23 | d3b696e | |
| 8.7c | The £15 Redelivery link | ✅ accepted 2026-11-24 | e30dde0 | |
| 8.8a | Money screen | ✅ accepted 2026-11-24 | 0045661 | |
| 8.8b | Money flags | ✅ accepted 2026-11-26 | b6ab9bc | |
| 8.8c | Stripe refund and dispute events | ✅ accepted 2026-11-26 | 040aa8f | |
| 9.1a | Cakes list | ✅ accepted 2026-11-26 | cae2c70 | |
| 9.1b | Add or edit a cake | ✅ accepted 2026-11-26 | b8964c7 | |
| 9.1c | Options card | ✅ accepted 2026-11-26 | 4735edb | |
| 9.2a | Cake photos | ✅ accepted 2026-11-27 | 2ec1e75 | |
| 9.2b | Cake videos | ✅ accepted 2026-11-27 | 31abd75 | |
| 9.2c | Card video | ✅ accepted 2026-11-30 | 0ed553f | |
| 9.3a | Availability: the calendar | ✅ accepted 2026-11-30 | dde122e | |
| 9.3b | Availability: HOW MANY / HOW SOON, Close a day / a range | ✅ accepted 2026-11-30 | e71a0b0 | |
| 9.4a | Content: the screen and the FAQ editor | ✅ accepted 2026-11-30 | fb5b9c2 | |
| 9.4b | Content: the legal page editor (revisions) | ✅ accepted 2026-11-30 | 14d640c | |
| 9.4c | Content: page photos | ✅ accepted 2026-12-01 | 04680fd | |
| 9.5a | Gallery: the list, ON HOME, the star | ✅ accepted 2026-12-01 | f4818ba | |
| 9.5b | Gallery: Add photos and Edit photo | ✅ accepted 2026-12-01 | 50631af | |
| 9.6a | Google reviews: the screen, Check now, the sync | ✅ accepted 2026-12-01 | f32b8ec | |
| 9.6b | Google reviews: Connect Google | ✅ accepted 2026-12-01 | b5c67e0 | |
| 9.7a | Settings | ✅ accepted 2026-12-01 | ab9a018 | |
| 9.7b | Emails: the thirteen rows and switches, sign-off and note, Send me a test, Sending / Where replies go | ✅ accepted 2026-12-02 | db6fa0d | |
| 9.7c | Emails: the send log and Send again | ✅ accepted 2026-12-02 | 6b3dd8a | |
| 9.7d | Emails: bounces — Delivered / Bounced from Postmark, Fix and send, the “E-mail bounced” flag | ✅ accepted 2026-12-02 | 06c0d55 | |
| 9.7e | Team: roles, Change access, Edit, Remove, signed-in devices | ✅ accepted 2026-12-02 | 6a38e0c | |
| 9.7f | Team: Invite someone, invited rows (Resend · Withdraw), the invite e-mail, Join the team | ✅ accepted 2026-12-03 | a16dea0 | |
| 9.8a | Enquiries: the list — header, note, filters with Possible spam, rows, Earlier, Show 20 more | ✅ accepted 2026-12-03 | c12d2ab | |
| 9.8b | Enquiry detail: answers, contact, photos, Inspired by, Has ordered before, That day; Reply by email, Close / Reopen, Not spam | ✅ accepted 2026-12-03 | 15299c4 | |
| 9.8c | Turn into an order: Add an order filled in from the enquiry with its pictures; Save → Ordered; the order and the enquiry link to each other | ✅ accepted 2026-12-03 | beef498 | |
| 9.8d | Complaints: the Complaints (n) link, the list, the read-only complaint; the stored website message; complaint notes on Order detail open the complaint | ✅ accepted 2026-12-03 | bc10d7e | |
| 8.6d | Edit the order (manual orders) | ☐ | | |
| 8.7 | Payment links, Record a payment, Record a refund | ☐ | | |
| 8.8 | Money | ☐ | | |

## Phase 9 — Admin content and settings

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 9.1 | Cakes and Add or edit a cake | ✅ 9.1a–c accepted 2026-11-26 | 4735edb | ✅ |
| 9.2 | Media pipeline and the card video | ✅ 9.2a–c accepted 2026-11-27 – 2026-11-30 | 14cecff | ✅ |
| 9.3 | Availability | ✅ 9.3a–b accepted 2026-11-30 | c74ef83 | ✅ |
| 9.4 | Content: FAQ, legal pages, page photos | ✅ 9.4a–c accepted 2026-11-30 – 2026-12-01 | 2f26c1a | ✅ |
| 9.5 | Gallery admin | ✅ 9.5a–b accepted 2026-12-01 | 63af7b2 | ✅ |
| 9.6 | Google reviews | ✅ 9.6a–b accepted 2026-12-01 | ff7c0da | ✅ |
| 9.7 | Emails, Settings, Team | ✅ 9.7a–f accepted 2026-12-01 – 2026-12-03 | 5150ac0 | ✅ |
| 9.8 | Enquiries and complaints | ✅ 9.8a–d accepted 2026-12-03 | 10f958a | ✅ |
| 9.9a | Print the order (one A4 page) and Export CSV on Orders | ✅ accepted 2026-12-05 | 433ddd3 | ✅ |
| 9.9b | Export this customer’s data (ZIP) and the THEIR DATA buttons on Order detail, Enquiry detail and the complaint page | ✅ accepted 2026-12-06 | cdc47ee | ✅ |
| 9.9c | Delete this customer (the conditions, the confirm, what is removed and kept) | ✅ accepted 2026-12-08 | 0f7cb91 | ✅ |

## Phase 10 — Hardening

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 10.1 | Jobs complete | ✅ accepted 2026-12-08 | b9a5d89 | ✅ |
| 10.2 | Privacy, limits, security | ☑ 10.2a ✅ accepted 2026-12-08 (5434c35); 10.2b ✅ accepted 2026-12-08 (014c446); 10.2c ✅ accepted 2026-12-08 (3de8035) | | |
| 10.3 | SEO | ✅ accepted 2026-12-09 | a000fe2 | |
| 10.4a | Accessibility and motion: checks and fixes | ✅ accepted 2026-12-09 | 68a6586, 491d57c | split from 10.4 |
| 10.4b | Accessibility and motion: the `/dev/checklist` page (ANIMATIONS §9 + every ANIM's acceptance lines) | ✅ accepted 2026-12-09 | cdd98fb | split from 10.4 |
| 10.5 | Performance and devices | ✅ accepted 2026-12-10 | 6d61338 | |
| 10.D1 | Design change (Bohoka 2026-12-10, between phases): `/cakes` on white — no pink band; tablet/desktop cards with a soft shadow; phone cards edge to edge in 2 columns, touching, square corners except the block's 4 outer corners, a faint hairline between them, no View: the whole card is the link and presses (ANIM-07) — on Home's phone cake row too. The card corner button and its video (ANIM-11) removed everywhere (Bohoka „tűnjön el mindenhonnan”): the card shows the video's still. Card text spacing: more room under the picture, the price and View kept clear of the corner. The card video taken out of the whole system (admin field, upload, conversion, table: migration 0057); cards show photos. Phone grid: outer corners 24 / 196 (was 19), and the hairline along the last row's bottom edge. Phone header bar 82.5 px (150 % of 55): the mascot grows with it (× 82.5/77), the wordmark stays 244 px and moves right, „menu ›” re-centred, menu items centred below the bar (token `--header-height-compact`, `site-header.module.css`, `mascot.css`, `mobile-menu.module.css`; tests `header`, `mascot`, `mobile-menu` specs). Catalogue cards on tablet and desktop: no View, the whole card is the link (data-pressable="card": 5 % hover with a cursor, a button's press under a finger), a square picture and a low white strip (name and price on one line, description, tiers); three columns across 1200 design px (`cake-card.module.css`, `catalogue.module.css`, `scale-rows.ts` CARD_SHARE; tests `motion.test.ts`, `catalogue.spec.ts`). Phone catalogue card: square picture, lower white strip (196 × 306): the tiers above the serves at the left, the price at their right. Home cake row on tablet and desktop: the same card (no View anywhere now, `data-pressable="card"` on every card; `data-pressable-phone` removed), 381.33 wide, 28 apart, 40 from the sides (`home-band.module.css`; test `home.spec.ts`). Phone Home card: square picture and a much lower white strip, the tiers above the serves at the left, the price at their right. Tablet: the desktop card (`--u: 1px` inside the card, name 27 / price 17), big cards filling the page: the catalogue two in a row 40 px from the sides, Home cards a catalogue column wide; the catalogue pills and search at their desktop size on the tablet; cake page media on desktop and tablet: no thumbnails or side chevrons, ‹ dashes › under a much larger picture (`cake-media.tsx`, `cake-page.module.css`; test `cake-page.spec.ts`); a long name wraps to two lines from 768 up (test `catalogue.spec.ts`). Files: `catalogue-grid.tsx`, `catalogue.module.css`, `cake-card.tsx/.module.css`, `interactions.ts` (`data-pressable-phone`), `lib/catalogue.ts` (`gridEdges`), tokens `--shadow-cake-card-lift`, `--colour-line-hairline`. Tests: `catalogue.test.ts` (gridEdges), `catalogue.spec.ts` (white, corners, lines, press, tablet/desktop View stays), `cake-card.spec.ts` (phone: price instead of View). Bug fix (Bohoka's iPhone video, 2026-12-10): the bottom sheets rose in mid-screen and then jumped to the bottom — the first open started the way in on the centred dialog layout; the kind is now chosen while rendering, before the first frame (`overlay.tsx`; test `overlay.spec.ts` „the way in starts on the sheet layout”). White surfaces on the public site: no edge, a soft shadow (tokens `--shadow-surface`, `--public-edge`, `--public-lift`, `--public-fill`; the admin sets them to initial; buttons, pills, fields, search, cake page size options, step buttons and panel, status/change panels, checkout choices, cookie bar; test `surfaces.spec.ts`). Gallery: three columns on the tablet (`gallery.module.css`; test `gallery.spec.ts`). Sheets, root cause found (2026-12-11; the two earlier attempts did not fix it and were taken back): reproduced in WebKit (the engine of every iPhone browser) on a frame-by-frame video and measured — on open the browser focuses the first button, and the modal (`overflow: hidden`, still a scroll box) scrolled itself by the panel's height to show that button while the panel waited below the screen: the panel was drawn in place, rose past it and jumped back. The modal now clips (`overflow: clip`, cannot scroll; any scroll is reset as a fallback), the lightbox too; the drop is in pixels (the panel's height), and the slide starts once the open modal has been drawn twice (its blurred first frame can be slow), the panel waiting below meanwhile (`overlay.module.css`, `overlay.tsx`, `lightbox.module.css`; test `overlay.spec.ts`: the modal clips and never scrolls, every frame rises from below, never higher than its place). The gallery lightbox's page lock was written for any open dialog and also locked the page under every sheet; now only for the lightbox (`lightbox.module.css`). `my-order.spec.ts` checks contrast on the settled panel). “Your order” panel: each cake in its own white box with the soft shadow, no rule between them (`my-order.module.css`; test `my-order.spec.ts`). The cake page opens out of the card: the card's picture grows into the page's main picture, the page fades in around it (`src/motion/card-to-page.ts`, `cake-media.tsx`, `motion-root.tsx`; tests `card-to-page.test.ts`, `card-to-page.spec.ts`); phone placeholder for a cake without photos now has its 384 × 471 shape (test `cake-page.spec.ts`). “Show the next …” on /cakes and /gallery: plain text again on tablet and desktop (the 12-10 shadow had been left on it), the phone keeps its white button (Bohoka); the gallery's desktop styles after the grid (captions, paging, Show the next, the closing box) had slipped into the tablet-only block on 12-10 and are back (`gallery.module.css`). “Leave the cake plain?” buttons the usual button size at every width (test `cake-add.spec.ts`, `surfaces.spec.ts`). Card → page made fluid (Bohoka 2026-12-11): measured on the preview the motion began 525 ms after the tap — the card only had the cake page's outline, the page itself was fetched on the tap; now each card loads its page in full when it comes into view (`cake-card.tsx` `prefetch`) and the cake page's code is set up ahead (`warmCakePage`, `motion-root.tsx`); 450 ms on the sheet curve (leaves at once, settles softly), the page fades in from a tenth to 60 %, the copy on its own layer; a second visit to the same cake renders afresh before the first frame (`fresh-on-visit.tsx` layout effect), so the copy never blinks (tests `card-to-page.spec.ts`: nothing fetched on the tap, motion within 250 ms, one copy on a second visit). Gallery: the tile turns into the lightbox photo the same way — from the tile's own crop and corners, 450 ms on the sheet curve, waiting two drawn frames, the tile stepping aside; back into it on close (the old zoom started about 100 px off the tile) (`src/motion/zoom-from-tile.ts`, `lightbox.tsx`; tests `zoom-from-tile.test.ts`, `gallery.spec.ts`). Bespoke redesigned: the title on the left, How this works + Ideally ask this far ahead in one soft panel, the questions as open rows with hairlines (no cards; second round, Bohoka „nem kell mindennek keret”), an unnumbered Fraunces title left of the answers from 768 up, the Anything else hint as a faint placeholder, “The date” / “Your details”; fix: Your details had the three fields in a row and the e-mail field ran off the page from 768 to 1280 — now the name across and phone + e-mail side by side, and a long pill wraps on the narrowest phones (`bespoke-page.tsx`, `bespoke-form.tsx`, `bespoke.module.css`; test `bespoke.spec.ts`) Header mascot (ANIM-04) waits for the page (Bohoka 2026-12-11): measured on a slower phone the slide ran 1.1–1.3 s before the page had finished loading, so it was often over unseen or stuttered; now it waits paused at its hidden start until the page has loaded, its fonts are in, the browser is idle, the tab is in view and five smooth frames in a row have been drawn — at the latest 4 s after the start (a background tab waits until it is looked at); the cake-page code warm-up waits until the slide is over (`layout.tsx` MASCOT_INTRO, `mascot.css` play state, `motion-root.tsx`; tests `mascot.spec.ts`: starts after the load event, a background tab waits) Bug fixes (Bohoka 2026-12-11, “oldd meg a hibákat … nagy leterheltséggel is”): (1) stuck hovers — reproduced on the gallery (a tile stayed at 110 % after the lightbox closed); the hover engine now checks every grown element on each mouse move and shrinks any whose cursor has gone, and shrinks all when the cursor leaves the window, the tab hides or the page comes back from the back-forward cache; a programmatically focused button no longer counts as keyboard-hovered; a hovered field reached with Tab shrinks (ANIM-05) (`interactions.ts`). (2) Hover growth never runs off the screen or out of a clipping box: it grows towards the side with room, and less only when neither side has any (found at phone width with a mouse: the edge-to-edge catalogue cards, the About cards, the full-width Add to your order) (`interactions.ts` fitAxis/fitOf; test `fit.test.ts`). (3) The first tap was lost while the page's code was loading (measured at 6× slower CPU: the menu and Add to your order needed a second tap every time): an inline script holds a press on a button that React has not hydrated yet and plays it once as soon as that button is ready (`layout.tsx` EARLY_PRESS). (4) The four inline head scripts shared their short names (the mascot's `late` broke the new press script and the mascot's smooth-frames wait); each now runs in its own function. (5) The hero's hover / keyboard pause is worked out again on every move, scroll, tap and tab change, so a missed “pointer left” never stops the slides (`hero-slider.tsx`); its pause while hovered stays (Decided 2026-10-15) — changed by Bohoka 2026-12-11 (1A): it now pauses only while the mouse is on a control (a dash, the pause button, a button or link on a slide), see DEVIATIONS. (6) Freeze after coming back: tested freeze / resume in five states, the back-forward cache with the menu, sheet and lightbox open, and a page left open while a new version went up — all recover; on a new version Next reloads the page on its first server request (the press that triggered it is lost) — Vercel Skew Protection would let an open page finish on its own version (Later, launch). Stress: random-action monkey runs (300–400 steps; phone, desktop, 4× CPU, WebKit), hover storms on 9 pages, dialog loops, early-tap and lifecycle scripts, each run at least five times. Tests: `e2e/robustness.spec.ts`, `src/motion/fit.test.ts`. | ✅ accepted 2026-12-11 | e75a6a7 | ✅ |

## Phase 11 — Launch (only with Bohoka)

| Slice | Title | Status | Commit | Accepted by Bohoka |
|---|---|---|---|---|
| 11.1 | Staging | ☑ split: 11.1a code for staging — built, waiting for Bohoka; 11.1b setting up the real staging with Bohoka (Linda's Vercel and Neon) — ☐ | | |
| 11.2 | Live configuration | ☐ | | |
| 11.3 | Content and go-live | ☐ | | |

- **Phase 11 plan sent 2026-12-10; Bohoka's answers 2026-12-11: 1A 2A 3A 4A 5A** — (1) staging and live on Vercel (London, `lhr1`) with a Neon database in London, both in Linda's accounts; (2) Vercel Cron calls `/api/jobs/tick` every minute (Vercel Pro); (3) alerts: the built-in Vercel and Neon e-mail notifications, no Sentry; (4) alerts go to Bohoka; (5) staging at `staging.<Linda's domain>`. Branch `phase-11-launch`. Also 2026-12-11: 10.D1 accepted; the cake cards stay as they are (nothing more to that earlier sentence).
- **11.3 pre-launch list:** Vercel Skew Protection on — Linda turns it on in the Vercel project (Bohoka 2026-12-11, 2A), so a page left open while a new version goes live keeps working on its own version.
- Bohoka 2026-12-11 (3A): the earlier open questions keep their recommended answers — How this works box, the numbers, “The date” / “Your details” titles, no reverse morph on Back, the Total rule, the edge on the Home slider arrows; no code change.
- **My order Continue waits for its press (2026-12-16, Bohoka B)** — `ContinueLink` in `my-order.tsx` (press plays out, then close + `changePage`); the overlay skips links marked `data-close-late`. Test: my-order “Continue: its press plays out first …” (desktop); 72 passed across my-order, overlay-leave, checkout-steps.
- **Bespoke rebuild, desktop first (Bohoka 2026-12-16)** — plan of 9 slices B1–B9 sent; answers: 1A (150 people at most), 2A (date “31.12.26”), 3A (“Just because ✦” for Something else), 4A (Done goes round till every blank has an answer; “Not sure yet” counts), 5 budget starts at **£0**, 6A (the new answers replace §7.1's bands; old enquiries stay readable), 7 phone/tablet: Bohoka draws them later — this phase is desktop only, the current form stays below 1120 px. Built at `/bespoke/new` (noindex) till B8 can send; then it takes `/bespoke`'s place on desktop.
  - **B1 Intro + step indicator** — built, waiting for Bohoka. `src/components/bespoke-flow/` (`flow.tsx` the steps and the slide, `intro.tsx`, `stepper.tsx`, `steps.ts` pure order/positions, `flow-motion.ts`, `flow.module.css`), `src/app/(site)/bespoke/new/page.tsx`. As the page opens only the words and the button rise; the six picture slots then pop in round the page (top left → bottom left, bottom right → top right; 95 ms apart, 460 ms each, all within 0.95 s; they wait for the page's rise / reveal to end). Start enquiry: step 1 slides in from the right with the entrance's own bounces (940 ms) over the intro, which goes once covered; focus to the step's heading. Indicator as 1889:14538 (answers by a violet tick, current dark, line violet up to the current step). Tests: `steps.test.ts` (5), `e2e/bespoke-flow.spec.ts` (3, desktop; axe; reduced motion).
  - **B2 The occasion** — built, waiting for Bohoka. `occasion.tsx` / `.module.css` (four cards, illustrations from 1867:14474 as `public/bespoke/occasion-*.webp`), `glyphs.tsx` (the bride “i”, the moustache), `stepper.tsx` (the answer written in letter by letter, the line runs on, the next disc pops), `flow.tsx` (`StepsView`: the step changes in place — the press plays out, the parts leave left one by one, the next step's parts pop up; focus to its heading), `flow-motion.ts` (`whenPressed`, `sendOut`, `popIn`). Hover/focus: ANIM-07 growth, picture zoom 10 %, the title jokes (Wedding's black look with the red bride, party colours, moustache on the first “o”, the full stop springs into an upright “?”). Step 2 shows only its title for now (B3). Tests: steps.test.ts (7), bespoke-flow.spec.ts (6, desktop; 30/30 with --repeat-each=5).
  - **B3a When and how many: the sentence** — built (Bohoka: „mehet, folytasd”). `when-step.tsx` / `.module.css` (1868:14476): the title, “you can tell an aproximate data if you’re not sure in something”, the sentence “For ??? people on ???.” as one button (ANIM-07 growth; its six upright question marks — the first leaning left, the last right, as drawn — each grow 5 % in reading order, again and again), “let’s talk about your idea”. A second after the step has popped up, “click it to fill it in!” pops in, its arrow (`fill-arrow.tsx`, 1868:14844 as drawn) draws itself to the sentence, and the words wobble now and then. Screen readers hear “For how many people on which day. Fill it in.” The sentence and the button do nothing yet: the popups come in B3b. Tests: bespoke-flow.spec.ts (+2: the wave in reading order, the hint's wait and arrow, hover, axe; reduced motion = still, at once).
