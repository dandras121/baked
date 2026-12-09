// Slice 10.4b: Bohoka's motion and accessibility checklist (BUILD-PLAN 10.4; Phase 10 plan, answer 2 A).
// Every line is ANIMATIONS §9 or an ANIM's own acceptance line (§5–§7J), in Hungarian, with where to look.
// It adds no rule of its own: if a line and the docs ever disagree, the docs win.

export type CheckLink = { href: string; label: string };
export type CheckItem = { id: string; text: string; source: string };
export type CheckGroup = {
  id: string;
  title: string;
  /** How and where to try it. */
  how: string;
  links: CheckLink[];
  items: CheckItem[];
};

export const STORAGE_KEY = "bbl-dev-checklist-v1";

export const GROUPS: CheckGroup[] = [
  {
    id: "global",
    title: "Mindenhol",
    how: "Telefonon és 402 × 902-es ablakban nézd. Csökkentett mozgás iPhone-on: Beállítások → Kisegítő lehetőségek → Mozgás → Mozgás csökkentése.",
    links: [{ href: "/", label: "Home" }],
    items: [
      {
        id: "g-under-1s",
        text: "Minden animáció 1 másodpercen belül véget ér (menü nyitása 0,87 s, zárása 0,76 s, menüpont választása 0,92 s, írható mezők 0,2–0,46 s).",
        source: "A§9",
      },
      {
        id: "g-no-shift",
        text: "Sehol nem ugrik el semmi, amikor egy aláhúzás megjelenik vagy mozog.",
        source: "A§9",
      },
      {
        id: "g-reduced",
        text: "Csökkentett mozgással semmi nem mozog: minden azonnal a helyén van.",
        source: "A§9",
      },
    ],
  },
  {
    id: "menu",
    title: "Mobilmenü (ANIM-01, 02, 03)",
    how: "Telefonon, majd tabletméretben is (1024 × 1366 és 820 × 1180; a számítógépen az ablakot keskenyítve vagy az eszköznézettel). A „menu” gombbal nyisd és zárd.",
    links: [
      { href: "/", label: "Home" },
      { href: "/cakes", label: "Cakes" },
      { href: "/faq", label: "FAQ" },
    ],
    items: [
      {
        id: "m-ring",
        text: "A rózsaszín gyűrű a nyitás közepén láthatóan szélesebb, mint a végén; a nyitott menü tiszta fehér, egyik sarkában sem látszik rózsaszín.",
        source: "A§9",
      },
      {
        id: "m-texture",
        text: "A gyűrűn belüli textúra nem nagyítódik, miközben a kör nő.",
        source: "A§9",
      },
      {
        id: "m-arrow",
        text: "A nyíl láthatóan átfordul, és a körös szakasz felénél élével áll (ott a legvékonyabb).",
        source: "A§9",
      },
      {
        id: "m-order",
        text: "A menüpontok soha nem jelennek meg rózsaszín fölött; a közösségi blokk csak akkor jön, amikor a képernyő már teljesen fehér.",
        source: "A§9",
      },
      {
        id: "m-close",
        text: "A zárás (ANIM-02) pontosan a nyitás fordítottja: előbb a közösségi blokk tűnik el, aztán a menüpontok és az aláhúzás, végül a körök.",
        source: "A§9",
      },
      {
        id: "m-current",
        text: "A mobilmenüben az aktuális oldal pontját megérintve (vagy a desktop menüben rákattintva) az oldal újratölt: a tetejére ugrik, a szűrők törlődnek.",
        source: "A§9",
      },
      {
        id: "m-select",
        text: "Menüpont választásakor (ANIM-03) először a megérintett pont kap aláhúzást, csak utána mozdul más; az új oldal a zsugorodó körök alatt tűnik elő; nincs fehér villanás, és az új oldal sem villan fel takaratlanul.",
        source: "A§9",
      },
      {
        id: "m-back-after",
        text: "Menüpont választása után a Vissza gomb az előző oldalt mutatja, zárt menüvel.",
        source: "A§9",
      },
      {
        id: "m-footer",
        text: "A lábléc linkjei és a Home oldal gombjai simán nyitják az oldalakat, menü-animáció nélkül.",
        source: "A§9",
      },
      {
        id: "m-newtab",
        text: "Ctrl/Cmd-kattintás vagy középső gombos kattintás egy menüponton rendesen új lapot nyit (számítógépen, keskeny ablakban).",
        source: "A§9",
      },
      {
        id: "m-fast",
        text: "Ha gyorsan többször egymás után megnyomod a „menu” gombot, a menü nem akad össze.",
        source: "A§9",
      },
      {
        id: "m-keyboard",
        text: "Billentyűzettel: a fókusz a nyitott menübe kerül, az Esc bezárja, és a fókusz visszatér a „menu” gombra.",
        source: "A§9",
      },
      {
        id: "m-back-open",
        text: "Nyitott menünél a böngésző Vissza gombja bezárja a menüt (ANIM-02) és az oldalon marad; zárt menü után a Vissza rendesen az előző oldalra visz (nincs fölösleges lépés).",
        source: "A§9",
      },
      {
        id: "m-landscape",
        text: "Fekvő tablet (1024 × 768): a menüpontok y 106-nál kezdődnek, egy lépéssel később jelennek meg (soha nem rózsaszín fölött), a közösségi blokk 110 px-re van az aljától; nyitott menüvel elforgatva nyitva marad és az új méretre igazodik.",
        source: "A§9",
      },
      {
        id: "m-tablet",
        text: "Tablet (768–1119 px): a tablet fejléce látszik, a „menu” gomb a jobb szélen van, a nyitott menü minden sarka fehér, és a fejléc szörnye (ANIM-04) a telefonos értékekkel érkezik.",
        source: "A§9",
      },
    ],
  },
  {
    id: "anim-04",
    title: "Fejléc szörnye (ANIM-04)",
    how: "Új privát (inkognitó) lapon nyisd meg az oldalt: a látogatás első betöltésénél fut.",
    links: [{ href: "/", label: "Home" }],
    items: [
      {
        id: "a04-in",
        text: "Az első pillanatban nem látszik; a fejléc alsó éle mögül csúszik be (soha nem az oldal fölött); összesen 0,6 s.",
        source: "A§9 · ANIM-04",
      },
      {
        id: "a04-once",
        text: "Csak a látogatás első betöltésénél fut: a következő oldalon és újratöltés után már nem.",
        source: "A§9 · ANIM-04",
      },
      {
        id: "a04-end",
        text: "Megérkezés után pontosan olyan, mint a Figma fejlécen: 15°-kal jobbra döntve, nagy, a fejléc sávja levágja — telefonon, tableten és desktopon.",
        source: "A§9 · ANIM-04",
      },
    ],
  },
  {
    id: "anim-05",
    title: "Írható mezők (ANIM-05)",
    how: "Próbáld a keresőt, a Contact és a Bespoke űrlapot, a tortaoldal feliratmezőjét, a rendelés mezőit és a kártyamezőt.",
    links: [
      { href: "/cakes", label: "Cakes (kereső)" },
      { href: "/contact", label: "Contact" },
      { href: "/bespoke", label: "Bespoke" },
      { href: "/cakes/the-lothian", label: "The Lothian (felirat)" },
    ],
    items: [
      {
        id: "a05-desktop",
        text: "Egérrel: rámutatva a mező 110 %-ra nő, elhúzva visszaáll; lenyomva 100 %, felengedéskor megjelenik a kurzor, és gépelés közben 100 % marad; kilépéskor nem mozdul.",
        source: "A§9 · ANIM-05",
      },
      {
        id: "a05-phone",
        text: "Telefonon: megnyomva 90 %-ra zsugorodik, felengedéskor kinyílik a billentyűzet, és a mező visszarugózik 100 %-ra.",
        source: "A§9 · ANIM-05",
      },
      {
        id: "a05-all",
        text: "A mező körül semmi nem mozdul; ugyanígy működik a nyilvános oldal minden mezője, a később adminból felvitt tartalomban is; csökkentett mozgással nem méreteződik.",
        source: "A§9 · ANIM-05",
      },
    ],
  },
  {
    id: "anim-06",
    title: "Lábléc szörnye (ANIM-06)",
    how: "Görgess le az oldal aljára, lassan.",
    links: [
      { href: "/", label: "Home" },
      { href: "/about", label: "About" },
    ],
    items: [
      {
        id: "a06-in",
        text: "Addig nem látszik, amíg a sarka kb. 80 %-ban a képernyőn nincs; aztán a jobb alsó sarokból, kicsit jobban megdöntve emelkedik be, és 0,6 s alatt pontosan a rajzolt helyére és vágására áll.",
        source: "A§9 · ANIM-06",
      },
      {
        id: "a06-once",
        text: "Fel- és visszagörgetve nem ismétlődik; egy új oldalon újra lejátszódik; csökkentett mozgással (vagy JavaScript nélkül) egyszerűen ott van.",
        source: "A§9 · ANIM-06",
      },
    ],
  },
  {
    id: "anim-07",
    title: "Nyomható elemek (ANIM-07)",
    how: "Gombok, pillek, kártyák, nyilak, menüpontok a nyilvános oldalon; egérrel és telefonon is.",
    links: [
      { href: "/", label: "Home" },
      { href: "/cakes", label: "Cakes" },
      { href: "/admin", label: "Admin" },
    ],
    items: [
      {
        id: "a07-mouse",
        text: "Egérrel: rámutatva simán 110 %-ra nő (0,24 s), elhúzva visszaáll (0,2 s); lenyomva tartva 100 %, felengedéskor visszarugózik 110 %-ra, és csak felengedéskor működik.",
        source: "A§9 · ANIM-07",
      },
      {
        id: "a07-touch",
        text: "Telefonon: megnyomva 90 %-ra zsugorodik, felengedéskor egy pici túllendüléssel visszarugózik és működik; ha egy gombon kezdesz görgetni, az soha nem indítja el.",
        source: "A§9 · ANIM-07",
      },
      {
        id: "a07-links",
        text: "A mondatokban lévő szöveglinkek csak színt váltanak; egy növő elem körül semmi nem mozdul.",
        source: "A§9 · ANIM-07",
      },
      {
        id: "a07-admin",
        text: "Az adminban semmi nem méreteződik.",
        source: "A§9 · ANIM-07",
      },
      {
        id: "a07-tablet",
        text: "Tableten trackpaddel vagy egérrel úgy viselkedik, mint desktopon; érintéssel úgy, mint telefonon.",
        source: "A§9 · ANIM-07",
      },
    ],
  },
  {
    id: "anim-08",
    title: "Desktop menü aláhúzása (ANIM-08)",
    how: "Legalább 1120 px széles ablakban kattints a fejléc menüpontjaira, jobbra és balra is.",
    links: [{ href: "/", label: "Home" }],
    items: [
      {
        id: "a08-slide",
        text: "Másik pontra kattintva az aláhúzás azonnal elindul, útközben kicsit megnyúlik, enyhén túllendül, és kb. 0,4 s alatt az új pont alá áll; végig ugyanolyan magas és fényes; mindkét irányban ugyanígy.",
        source: "A§9 · ANIM-08",
      },
      {
        id: "a08-bold",
        text: "A félkövérre váltás nem okoz ugrást; csökkentett mozgással az aláhúzás egyszerűen megjelenik az új pont alatt.",
        source: "A§9 · ANIM-08",
      },
    ],
  },
  {
    id: "anim-09",
    title: "Lenyíló sorok (ANIM-09)",
    how: "A FAQ kérdéseit nyisd és zárd.",
    links: [{ href: "/faq", label: "FAQ" }],
    items: [
      {
        id: "a09-roll",
        text: "A válasz kb. egyharmad másodperc (0,36 s) alatt simán legördül, és ugyanígy, fordítva gördül vissza; az alatta lévő tartalom vele mozog, semmi nem fedi egymást és nem ugrik.",
        source: "A§9 · ANIM-09",
      },
      {
        id: "a09-arrow",
        text: "A nyíl úgy fordul át, mint a telefonos menü nyila (a felénél a legvékonyabb), és nyitva felfelé mutat.",
        source: "A§9 · ANIM-09",
      },
      {
        id: "a09-one",
        text: "Egy másik kérdést megnyitva az előző ugyanabban a pillanatban bezárul.",
        source: "A§9 · ANIM-09",
      },
    ],
  },
  {
    id: "anim-10",
    title: "Csúszka-jelző csíkok (ANIM-10)",
    how: "A hero, a vélemények, telefonon az About kártyák és a tortaoldal képei, a Gallery nagyított nézete. A 8 elemes próbacsúszka a /dev/components oldalon van.",
    links: [
      { href: "/", label: "Home" },
      { href: "/about", label: "About" },
      { href: "/cakes/the-lothian", label: "The Lothian" },
      { href: "/gallery", label: "Gallery" },
      { href: "/dev/components", label: "8 elemes csúszka" },
    ],
    items: [
      {
        id: "a10-five",
        text: "Legfeljebb 5 csík; az aktív a leghosszabb és legsötétebb, a szomszédai kicsit hosszabbak.",
        source: "A§9 · ANIM-10",
      },
      {
        id: "a10-window",
        text: "8 elemnél az ablak a 3. elemig áll, onnan minden lépéssel tolódik, az aktív csík középen marad, a végén az aktív a 4., majd az 5. helyre lép.",
        source: "A§9 · ANIM-10",
      },
      {
        id: "a10-smooth",
        text: "Minden változás sima, 0,36 s-os hossz- és színváltás; a szélein a csíkok benőnek és elhalványulnak.",
        source: "A§9 · ANIM-10",
      },
      {
        id: "a10-tap",
        text: "Egy csíkra koppintva a hozzá tartozó elemre ugrik; egy vélemény- vagy About-kártyára koppintva az középre áll, és a csíkok követik.",
        source: "A§9 · ANIM-10",
      },
      {
        id: "a10-same",
        text: "Ugyanaz a jelző a herón, a véleményeken, az About kártyákon, a telefonos tortaképeken és a nagyított Gallery nézetben, minden méretben ugyanakkora; a Home tortakarusszelén nincs ilyen.",
        source: "A§9 · ANIM-10",
      },
    ],
  },
  {
    id: "anim-11",
    title: "Tortakártya videója (ANIM-11)",
    how: "A Cakes oldalon a próbavideós tortáknál (pl. The Lothian, Bramble & Cream, Sugar Peony) a kártya sarokgombja.",
    links: [{ href: "/cakes", label: "Cakes" }],
    items: [
      {
        id: "a11-button",
        text: "A sarokgomb rámutatva nő, és reagál a megnyomásra.",
        source: "A§9 · ANIM-11",
      },
      {
        id: "a11-open",
        text: "Felengedéskor a kép 0,5 s alatt a helyén nagyobbodik és belenagyít; a torta a kép alsó élén marad; a cím lassan az alsó sorba zsugorodik; a leírás és a szintek lágyan elhalványulnak és kicsit zsugorodnak; a nyilak befelé fordulnak, mint a menü nyila.",
        source: "A§9 · ANIM-11",
      },
      {
        id: "a11-video",
        text: "A videó csak a teljes kinyílás után indul, a körbefordulásnál nem látszik újrakezdés, és nem lehet megállítani.",
        source: "A§9 · ANIM-11",
      },
      {
        id: "a11-close",
        text: "Bezáráskor a videó megáll, visszaáll az álló első képkockára, és minden visszafelé lejátszódik; egy másik kártyát megnyitva az első bezárul; a kártya mérete soha nem változik.",
        source: "A§9 · ANIM-11",
      },
      {
        id: "a11-design",
        text: "A tortaoldalon (ahová a kártya „Customise a design” gombja visz) a kártya forgó videója nem jelenik meg; a tortaoldal saját fotói és videói igen.",
        source: "ANIM-11",
      },
    ],
  },
  {
    id: "surface",
    title: "Felületi mozgások (ANIM-12–25)",
    how: "Mindegyik soron ott a hely. A rendelés lépéseihez és az Order confirmed oldalhoz tegyél egy tortát a kosárba, és fizess a Stripe tesztkártyával (4242 4242 4242 4242).",
    links: [
      { href: "/cakes", label: "Cakes" },
      { href: "/gallery", label: "Gallery" },
      { href: "/cakes/the-lothian", label: "The Lothian" },
      { href: "/contact", label: "Contact" },
    ],
    items: [
      {
        id: "a12",
        text: "ANIM-12 — Párbeszédablak (desktopon, pl. a lábléc „Cookie preferences” gombja): elhalványulva és kicsit nőve nyílik, gyorsabban zárul; a fókusz bekerül, zárás után visszatér a nyitó gombra.",
        source: "A§9 · A§7J",
      },
      {
        id: "a13",
        text: "ANIM-13 — Alsó lap telefonon (a lábléc „Cookie preferences” gombja, a rendelés összegző panelje): felcsúszik, lefelé húzva követi az ujjad; ha a harmadánál tovább vagy gyorsan engeded el, bezárul, különben visszarugózik.",
        source: "A§9 · A§7J",
      },
      {
        id: "a14",
        text: "ANIM-14 — Gallery nagyítás: a kép a csempéjéből nő ki, bezáráskor oda tér vissza (ha a csempe nem látszik, csak elhalványul); lapozáskor a kép 24 px-et csúszik és elhalványul, ujjal húzva követi az ujjad.",
        source: "A§9 · A§7J",
      },
      {
        id: "a15",
        text: "ANIM-15 — Süti sáv (első látogatás, privát lapon): kb. 0,7 s-mal az oldal megjelenése után, a fejléc szörnye után csúszik be; választáskor lecsúszik és elhalványul; nem veszi el a fókuszt.",
        source: "A§9 · A§7J",
      },
      {
        id: "a16",
        text: "ANIM-16 — Cakes szűrő és kereső: a kieső kártyák elhalványulnak, a maradók simán az új helyükre mennek, az újak beúsznak; a rács soha nem villan; a kereső a gépelés abbahagyása után kb. 0,15 s-mal frissít.",
        source: "A§9 · A§7J",
      },
      {
        id: "a17",
        text: "ANIM-17 — „Show the next …” (Cakes, Gallery): az új csempék egymás után emelkednek be; a gomb az új sor alá kerül; az oldal nem görget el.",
        source: "A§9 · A§7J",
      },
      {
        id: "a18",
        text: "ANIM-18 — Rendelés lépései: a régi tartalom elhalványul, az új kicsit felemelkedve jön; a kész lépés kitöltődik és pipát kap, az összekötő vonal kitöltődik; vissza lépve tükrözve; a fókusz a lépés címére kerül.",
        source: "A§9 · A§7J",
      },
      {
        id: "a19",
        text: "ANIM-19 — Hibák és értesítések (pl. Contact, üresen elküldve): a mező kerete azonnal vált, az üzenet 4 px-et lecsúszva beúszik, és az alatta lévő rész vele mozog; az értesítő dobozok magasságban kinyílnak; a visszaszámláló számjegyei mozgás nélkül váltanak.",
        source: "A§9 · A§7J",
      },
      {
        id: "a20",
        text: "ANIM-20 — Árak (méret vagy opció választása a tortaoldalon): a régi szám felfelé távozik, az új alulról érkezik; a szélesség nem ugrik.",
        source: "A§9 · A§7J",
      },
      {
        id: "a21",
        text: "ANIM-21 — Naptár hónapváltás (rendelés, dátum lépés): a régi hónap a lapozás irányába kicsúszik, az új a másik oldalról jön; a fókusz a ‹ › gombon marad.",
        source: "A§9 · A§7J",
      },
      {
        id: "a22",
        text: "ANIM-22 — Tortaoldal fő képe (desktop, tablet): nyíllal vagy bélyegképpel 0,24 s-os áttűnés; a bélyegkép kerete azonnal ugrik; telefonon csak ujjal lapozás van.",
        source: "A§9 · A§7J",
      },
      {
        id: "a23",
        text: "ANIM-23 — Fotók: csak akkor úsznak be, amikor tényleg most töltődnek be (nem a tárolt képek, nem a hero és nem a legnagyobb első kép).",
        source: "A§9 · A§7J",
      },
      {
        id: "a24",
        text: "ANIM-24 — Ragadós fejléc: árnyékot csak legörgetve kap, a tetején eltűnik; a mérete és a színe soha nem változik.",
        source: "A§9 · A§7J",
      },
      {
        id: "a25",
        text: "ANIM-25 — Order confirmed: a szörny egyszer kikukucskál a rendelésszám kártyája fölé, aztán nyugton marad; újratöltéskor nem ismétli.",
        source: "A§9 · A§7J",
      },
      {
        id: "a12-25-all",
        text: "Minden felugró elem a saját mozgásával érkezik és távozik, soha nem „pattan” elő; csökkentett mozgással mind azonnali.",
        source: "A§9 · A§7J",
      },
    ],
  },
  {
    id: "ui",
    title: "Kis UI-mozgások (UI-03, 06, 07, 08)",
    how: "A hero a Home tetején (az előnézeten a három próbadiával), a karusszelek a Home-on, a videók a Gallery-ben.",
    links: [
      { href: "/", label: "Home" },
      { href: "/contact", label: "Contact" },
      { href: "/gallery", label: "Gallery" },
    ],
    items: [
      {
        id: "u03",
        text: "UI-03 — Betöltés közben a gombon legalább 0,6 s-ig látszik a pörgő jel, és a gombot nem lehet kétszer megnyomni.",
        source: "A§9",
      },
      {
        id: "u06-fade",
        text: "UI-06 — A hero 0,4 s alatt úszik át a következő diára, és nem lép tovább, amíg rajta van az egér vagy a fókusz.",
        source: "A§9",
      },
      {
        id: "u06-loop",
        text: "UI-06 — Az érkező dia a távozó fölé úszik (nincs átlátszó pillanat); az előnézeten a három próbadia 1 → 2 → 3 → 1 körben megy; az élő oldal soha nem mutatja a próbadiákat.",
        source: "A§9",
      },
      {
        id: "u06-timer",
        text: "UI-06 — Csak a megtervezett hero esetén nincs időzítő; ha mellette van legalább egy aktív admin dia, N másodpercenként lép; csökkentett mozgással soha nem lép magától.",
        source: "A§9",
      },
      {
        id: "u07",
        text: "UI-07 — A karusszelek kártyánként állnak meg; telefonon és tableten nincs nyílgomb, desktopon van.",
        source: "A§9",
      },
      {
        id: "u08",
        text: "UI-08 — A Gallery videói csak akkor játszódnak (némítva), amikor a csempéjük aktív, egyszerre csak egy; csökkentett mozgással semmi nem indul el magától.",
        source: "A§9",
      },
    ],
  },
  {
    id: "a11y",
    title: "Akadálymentesség — amit csak ember tud megnézni (§10.13)",
    how: "A 10.4a-ban a gép már ellenőrizte: axe minden oldalon 0 hiba, egy teljes rendelés csak billentyűzettel, csökkentett mozgás minden oldalon, 320 px-nél nincs oldalra görgetés.",
    links: [{ href: "/cakes/the-lothian", label: "The Lothian" }],
    items: [
      {
        id: "x-voiceover",
        text: "iPhone-on VoiceOverrel (Beállítások → Kisegítő lehetőségek → VoiceOver) egy tortaoldalon felolvassa a tortát, az árat, az allergéneket, és a gombokat érthető néven.",
        source: "§10.13",
      },
      {
        id: "x-text-size",
        text: "Telefonon a szövegméretet nagyra állítva (Beállítások → Kijelző és fényerő → Szövegméret) semmi nem csúszik egymásra és nem lóg ki.",
        source: "§10.13",
      },
      {
        id: "x-keyboard",
        text: "Számítógépen egy rendelés csak billentyűzettel (Tab, Enter, Szóköz) végigvihető a fizetésig, és mindig látszik, hol a fókusz.",
        source: "§10.13",
      },
    ],
  },
];

export const ALL_IDS = GROUPS.flatMap((g) => g.items.map((i) => i.id));
