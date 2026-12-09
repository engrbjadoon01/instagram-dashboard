#!/usr/bin/env node
/**
 * "Avengers: Doomsday" — a Vox-style paper-collage documentary, 16:9 (1920x1080), Urdu voiceover.
 * Every entrance is timed from transcript.json (word times of voice.wav) with T(line, "word").
 * Facts: FACTS.md (English Wikipedia, "Avengers: Doomsday"). Photos: CREDITS.txt (Wikimedia Commons).
 *   node build.mjs && npx -y hyperframes@0.8.33 lint .
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { CSS, DEFS, HELPERS, FONTS, torn, cut as kitCut } from "./collage-kit.mjs";

const W = 1920, H = 1080;
const WORDS = JSON.parse(readFileSync(new URL("./transcript.json", import.meta.url), "utf8"));
const LINES = JSON.parse(readFileSync(new URL("./lines.json", import.meta.url), "utf8"));
const VOICE = existsSync(new URL("./voice.wav", import.meta.url));
const DUR = +(LINES.at(-1).end + 1.65).toFixed(2);
const f2 = (x) => (+x).toFixed(3);
/** start time of the n-th word `w` in voice line `li` (0-based line index, as in lines.json) */
const T = (li, w, n = 1) => { let c = 0; for (const x of WORDS) if (x.line === li && x.text === w && ++c === n) return +x.start.toFixed(3); throw new Error(`no word "${w}" #${n} in line ${li}`); };
const L = (li) => LINES[li];
const IMG = (n) => `assets/img/${n}`;
const cut = (id, src, x, y, w, extra = "") => kitCut(id, IMG(src), x, y, w, extra);

/* ---------- timeline + sound recorders ---------- */
const J = [];                      // timeline statements
const ENT = [];                    // every entrance time, for the 0.4 s density check
const SFX = [];
const sfx = (t, f, g = 0.5) => { SFX.push([+(+t).toFixed(3), f, g]); };
const js = (s) => J.push(s);
const mark = (t) => { ENT.push(+t); return f2(t); };
const enter = (sel, t, from, d = 0.42, snd = "paper-slide", g = 0.7) => { js(`enter("${sel}", ${mark(t)}, ${JSON.stringify(from)}, ${d});`); if (snd) sfx(t, snd, g); };
const pop = (sel, t, r = 0, snd = "paper-flick", g = 0.55) => { js(`pop("${sel}", ${mark(t)}, ${r});`); if (snd) sfx(t, snd, g); };
const slam = (sel, t, rot = 0, snd = "paper-tap", g = 0.95) => { js(`slam("${sel}", ${mark(t)}, ${rot});`); if (snd) sfx(t + 0.17, snd, g); };
const draw = (sel, t, d = 0.32, snd = "marker", g = 0.5) => { js(`draw("${sel}", ${mark(t)}, ${d});`); if (snd) sfx(t, snd, g); };
const drop = (sel, t, from, rot, d = 0.45, snd = "paper-tap", g = 0.85) => { js(`tl.fromTo("${sel}", ${JSON.stringify(Object.assign({ opacity: 1 }, from))}, { opacity: 1, x: 0, y: 0, rotation: ${rot}, scale: 1, duration: ${d}, ease: sm("back.out(1.3)", ${d}), immediateRender: false }, ${mark(t)});`); if (snd) sfx(t + d * 0.7, snd, g); };
const sheet = (sel, t, axis, from) => { js(`tl.set("${sel}", { display: "block" }, ${f2(t - 0.02)});`); js(`sheetIn("${sel}", ${mark(t)}, "${axis}", ${from});`); sfx(t - 0.05, "paper-slide", 1.0); sfx(t - 0.05, "whoosh", 0.25); };
const hide = (sel, t) => js(`tl.set("${sel}", { display: "none" }, ${f2(t)});`);
const drift = (sel, t0, t1, s = 1.045, origin = "960px 540px") => js(`tl.fromTo("${sel}", { scale: 1 }, { scale: ${s}, transformOrigin: "${origin}", duration: ${f2(t1 - t0)}, ease: "none", immediateRender: false }, ${f2(t0)});`);

/* ---------- building blocks ---------- */
const tagE = (id, text, x, y, kind = "", rot = 0) => `<div class="tag ${kind}" id="${id}" style="left:${x}px; top:${y}px; transform: rotate(${rot}deg);">${text}</div>`;
const t3d = (id, text, x, y, size, extra = "") => `<div class="t3d" id="${id}" style="left:${x}px; top:${y}px; font-size:${size}px; ${extra}">${text}</div>`;
const stampE = (id, src, text, x, y, pos = "50% 30%") => `<div class="stamp" id="${id}" style="left:${x}px; top:${y}px;"><div style="background-image:url(${IMG(src)}); background-position:${pos};"></div><b>${text}</b></div>`;
const taped = (id, src, x, y, w, h, rot, caption = "", pos = "50% 50%") => `<div class="photo" id="${id}" style="left:${x}px; top:${y}px; width:${w + 36}px; transform: rotate(${rot}deg);">
    <div style="width:${w}px; height:${h}px; overflow:hidden; background:url(${IMG(src)}) ${pos} / cover;"></div>
    ${caption ? `<div class="cap">${caption}</div>` : ""}<i class="tape" style="left:-34px; top:-12px; transform: rotate(-28deg);"></i><i class="tape" style="right:-34px; top:-10px; transform: rotate(24deg);"></i></div>`;
const sheetWrap = (id, bg, inner, extra = "") => `<div class="sheetw" id="${id}" style="display:none; left:-90px; top:-90px; width:${W + 180}px; height:${H + 180}px; ${extra}">
    <div class="sheet" style="clip-path:${torn(W + 180, H + 180, "ltrb", 28, 26)}; background:${bg}; overflow:hidden;">
      <div class="inner" style="position:absolute; left:90px; top:90px; width:${W}px; height:${H}px;">${inner}</div></div></div>`;
const news = (id, txt, x, y, w, r) => `<div class="news" id="${id}" style="left:${x}px; top:${y}px; width:${w}px; transform: rotate(${r}deg); clip-path:${torn(w, 120, "lr", 8, 14)};">${txt}</div>`;
const xmark = (id, x, y, c = "#D9352B") => `<svg class="xm" id="${id}" style="left:${x}px; top:${y}px;" width="44" height="44"><path d="M6 6 L38 38 M38 6 L6 38" stroke="${c}" stroke-width="6" stroke-linecap="round"/></svg>`;
const spark = (id, x, y, c = "#F2C230") => `<svg class="xm" id="${id}" style="left:${x}px; top:${y}px;" width="70" height="70"><path d="M35 4 L35 24 M35 46 L35 66 M4 35 L24 35 M46 35 L66 35 M13 13 L25 25 M45 45 L57 57 M57 13 L45 25 M25 45 L13 57" stroke="${c}" stroke-width="6" stroke-linecap="round"/></svg>`;
const scrap = (id, x, y, w, h, c, r) => `<div class="xm" id="${id}" style="left:${x}px; top:${y}px; width:${w}px; height:${h}px; background:${c}; transform: rotate(${r}deg); box-shadow: 0 4px 6px rgba(0,0,0,0.2);"></div>`;
const dotc = (id, x, y, d, c) => `<div class="xm" id="${id}" style="left:${x}px; top:${y}px; width:${d}px; height:${d}px; border-radius:50%; background:${c};"></div>`;
const svgPaths = (paths) => `<svg width="${W}" height="${H}" style="position:absolute; left:0; top:0; overflow:visible; pointer-events:none;">${paths}</svg>`;
const mk = (id, d, extra = "") => `<path class="mk" id="${id}" d="${d}" style="${extra}" />`;

/* ---------- fillers: one scene's pool of small pieces, used to fill any gap > 0.4 s ---------- */
const FILL = {};   // scene -> { spots: [[x,y,kind]], html: [] }
const fillers = (scene, spots) => { FILL[scene] = { spots, used: 0, html: [] }; return `<div id="${scene}F" style="position:absolute; inset:0;">@@FILL_${scene}@@</div>`; };
const PAL = ["#D9352B", "#F2C230", "#2F5BB7", "#F4EFE6", "#141210"];

/* ================= scene boundaries ================= */
const B = {
  s2: L(2).start - 0.3, s3: L(4).start - 0.3, s4: L(6).start - 0.25,
  s6: L(9).start - 0.3, s7: L(12).start - 0.3, s8: L(14).start - 0.3, s9: L(15).start - 0.3,
};
// eye dive: lands on the start of line 8 (the Russo brothers), where the map sheet arrives
const DIVE0 = T(6, "अदाकारी") - 0.05, DIVE1 = L(7).start + 0.2;
B.s5 = DIVE1 - 0.15;
const SCENES = [["s1", 0, B.s2], ["s2", B.s2, B.s3], ["s3", B.s3, B.s4], ["s4", B.s4, B.s5], ["s5", B.s5, B.s6], ["s6", B.s6, B.s7], ["s7", B.s7, B.s8], ["s8", B.s8, B.s9], ["s9", B.s9, DUR]];

/* ================= S1: hook ================= */
const s1 = `<div class="scene" id="s1" style="background:#ECE4D4;">
  <img src="${IMG("cinema.jpg")}" style="position:absolute; left:-60px; top:-40px; width:2100px; opacity:0.16; mix-blend-mode:multiply; filter:grayscale(1);" alt="" />
  <div id="s1in" style="position:absolute; inset:0;">
    <div id="s1grid" class="grid" style="left:40px; top:50px; width:600px; height:430px; transform: rotate(-4deg); clip-path:${torn(600, 430, "ltrb", 10, 18)};"></div>
    <div id="s1sun" style="position:absolute; left:650px; top:190px; width:660px; height:660px; border-radius:50%; background:#D9352B; opacity:0;"></div>
    ${news("s1n1", "Robert Downey Jr. as Doctor Doom: the masked ruler of the Eastern European country of Latveria.", 1360, 40, 500, 4)}
    ${news("s1n2", "The casting of Downey as new villain Doctor Doom was announced in July 2024.", 70, 900, 540, -3)}
    ${taped("s1im", "ironman.jpg", 90, 250, 430, 560, -5, "Iron Man", "50% 30%")}
    ${stampE("s1st", "ironman2.jpg", "INFINITY SAGA", 690, 40, "30% 40%")}
    ${cut("s1rdj", "rdj12.png", 1300, 260, 520)}
    <div id="s1tw" style="position:absolute; left:0; width:${W}px; top:330px; text-align:center;">
      <div class="t3d" id="s1t" style="position:relative; display:inline-block; font-size:200px;">IRON MAN</div></div>
    ${tagE("s1tg", "is coming back", 800, 590, "y", -2)}
    ${tagE("s1hero", "HERO", 1420, 820, "", 3)}
    ${svgPaths(mk("s1x1", "M 520 450 C 760 420, 1100 470, 1420 430") + mk("s1x2", "M 1400 870 C 1460 850, 1530 860, 1560 840") + mk("s1x3", "M 110 280 L 540 830 M 540 280 L 110 830", "stroke-width:10;"))}
    ${cut("s1doom", "doom11.png", 810, 150, 330)}
    <div class="sign r" id="s1v" style="left:745px; top:840px; transform: rotate(-4deg);">VILLAIN</div>
    ${fillers("s1", [[620, 520, "x"], [1250, 210, "spark"], [40, 500, "scrap"], [1820, 600, "x"], [600, 960, "dot"], [1180, 980, "scrap"], [1700, 330, "x"], [280, 180, "spark"], [1100, 60, "dot"], [40, 700, "x"]])}
  </div></div>`;
{
  const a = T(0, "आयरन"), b = T(0, "मैन"), c = T(0, "वापस"), d = T(0, "है");
  js(`tl.fromTo("#cam", { scale: 1.08 }, { scale: 1, transformOrigin: "960px 540px", duration: 2.4, ease: "power2.out", immediateRender: true }, 0);`);
  js(`tl.fromTo("#s1sun", { opacity: 1, scale: 0 }, { opacity: 1, scale: 1, duration: 0.4, ease: sm("back.out(1.6)", 0.4), immediateRender: true }, ${mark(0.04)});`); sfx(0.04, "paper-flick", 0.5);
  js(`tl.fromTo("#s1sun", { rotation: 0 }, { rotation: 0, scale: 1.1, duration: 4.6, ease: "sine.inOut", immediateRender: false }, 0.5);`);
  enter("#s1grid", 0.08, { x: -600, rotation: -14, end: -4 }, 0.4);
  drop("#s1im", Math.max(0.12, a - 0.05), { y: -900, rotation: -20 }, -5);
  pop("#s1t", b - 0.02, -3, "paper-tap", 0.9);
  enter("#s1n1", b + 0.25, { y: -300, rotation: 14, end: 4 }, 0.36, "paper-flick", 0.5);
  pop("#s1tg", c, 3);
  enter("#s1rdj", c + 0.3, { x: 900, rotation: 10 }, 0.45, "paper-slide", 0.9);
  pop("#s1st", d, -16);
  enter("#s1n2", d + 0.3, { y: 300, rotation: -14, end: -3 }, 0.36, "paper-flick", 0.5);
  const h = T(1, "हीरो"), n = T(1, "नहीं"), v = T(1, "विलन");
  js(`tl.to("#cam", { scale: 1.04, transformOrigin: "960px 600px", duration: ${f2(v - L(1).start)}, ease: "power1.in" }, ${f2(L(1).start)});`);
  pop("#s1hero", h, -8);
  draw("#s1x2", n, 0.2); draw("#s1x1", n + 0.12, 0.3, "marker", 0.4);
  draw("#s1x3", n + 0.32, 0.3, "marker", 0.4);
  js(`tl.to("#s1rdj", { x: 60, rotation: 4, duration: 0.3, ease: sm("power2.out", 0.3) }, ${f2(v - 0.1)});`);
  slam("#s1doom", v, 0);
  js(`tl.fromTo("#s1v", { opacity: 0, y: 260, rotation: -4 }, { opacity: 1, y: 0, rotation: -4, duration: 0.32, ease: sm("back.out(1.8)", 0.32), immediateRender: false }, ${mark(v + 0.28)});`); sfx(v + 0.28, "paper-tap", 0.9);
  js(`tl.to("#cam", { scale: 1, duration: 0.3, ease: "power3.inOut" }, ${f2(B.s2 - 0.05)});`);
  js(`tl.fromTo("#s1in", { x: 0 }, { x: -24, duration: ${f2(B.s2)}, ease: "none", immediateRender: false }, 0);`);
}

/* ================= S2: the date, the film ================= */
const s2 = sheetWrap("s2w", "#1F1D1B", `
    <img id="s2bg" src="${IMG("cinema.jpg")}" style="position:absolute; left:-80px; top:-60px; width:2300px; opacity:0.26; filter:grayscale(1);" alt="" />
    <div id="s2in" style="position:absolute; inset:0;">
    ${news("s2nw", "Avengers: Doomsday is scheduled to be released in the United States on December 18.", 1100, 300, 560, -4)}
    ${news("s2nw2", "It will be part of Phase Six of the MCU.", 560, 410, 380, 5)}
    ${taped("s2cin", "cinema.jpg", 1010, 110, 800, 470, 3, "In cinemas")}
    ${t3d("s2t", "18 DECEMBER", 80, 60, 150)}
    ${tagE("s2tg1", "2026 · US release", 92, 270, "y", -2)}
    ${tagE("s2tg2", "in over 4,000 US theaters", 92, 332, "w", 1)}
    ${cut("s2reel", "reel.png", 110, 430, 300)}
    <div class="sheetw" id="s2logo" style="left:520px; top:560px; width:820px; height:340px; opacity:0; transform: rotate(-2deg);">
      <div class="sheet" style="background:#F4EFE6; clip-path:${torn(820, 340, "ltrb", 10, 18)};"></div>
      <img src="${IMG("logo.png")}" style="position:absolute; left:60px; top:28px; width:700px;" alt="" />
      ${svgPaths(mk("s2u", "M 230 312 C 380 300, 520 306, 640 296"))}
    </div>
    ${tagE("s2e", "sequel to Endgame (2019)", 1380, 650, "", -2)}
    ${stampE("s2st", "clapper.jpg", "SEQUEL", 1650, 760, "50% 40%")}
    ${tagE("s2m", "Marvel Studios", 1380, 712, "r", 2)}
    <div id="s2badge" style="position:absolute; left:450px; top:880px; width:0; height:0;"></div>
    <div id="s2b" style="position:absolute; left:1390px; top:800px; width:230px; height:230px; border-radius:50%; background:#D9352B; border:6px solid #F4EFE6; opacity:0;">
      <div class="serif" id="s2n" style="position:absolute; left:0; right:0; top:22px; text-align:center; font-size:130px; line-height:1; color:#F4EFE6;">39</div></div>
    ${tagE("s2bt", "39th film in the MCU", 1110, 985, "y", -2)}
    ${fillers("s2", [[470, 380, "x"], [960, 40, "spark"], [40, 960, "scrap"], [1880, 860, "dot"], [1860, 60, "x"], [440, 980, "x"], [1840, 960, "spark"], [700, 470, "scrap"], [40, 400, "x"], [1880, 200, "dot"], [60, 40, "dot"], [880, 960, "spark"], [1880, 400, "x"], [600, 1000, "dot"], [960, 280, "x"], [1250, 40, "scrap"], [20, 820, "spark"], [1880, 700, "dot"]])}
    </div>`);
{
  const t0 = B.s2;
  sheet("#s2w", t0, "x", W + 260);
  hide("#s1", t0 + 0.5);
  drift("#s2in", t0, B.s3, 1.04, "700px 500px");
  js(`tl.fromTo("#s2bg", { x: 0, scale: 1.15 }, { x: -260, scale: 1, duration: ${f2(B.s3 - t0)}, ease: "none", immediateRender: true }, ${f2(t0)});`);
  slam("#s2t", T(2, "अठारह"), -2);
  enter("#s2nw", T(2, "अठारह") + 0.25, { x: 800, rotation: 12, end: -4 }, 0.36, "paper-flick", 0.5);
  enter("#s2nw2", T(2, "दिसंबर") + 0.45, { y: -300, rotation: -10, end: 5 }, 0.36, "paper-flick", 0.4);
  pop("#s2tg1", T(2, "दिसंबर"), 4);
  pop("#s2tg2", T(2, "को") + 0.05, -3);
  js(`tl.fromTo("#s2reel", { opacity: 1, x: -700, rotation: -360 }, { opacity: 1, x: 0, rotation: 0, duration: 0.5, ease: sm("power3.out", 0.5), immediateRender: false }, ${mark(T(2, "दिसंबर") + 0.2)});`); sfx(T(2, "दिसंबर") + 0.2, "paper-slide", 0.8);
  js(`tl.to("#s2reel", { rotation: 540, duration: ${f2(B.s3 - T(2, "दिसंबर") - 0.75)}, ease: "none" }, ${f2(T(2, "दिसंबर") + 0.75)});`);
  drop("#s2cin", T(2, "सिनेमा"), { y: -800, rotation: -12 }, 3);
  drop("#s2logo", T(2, "एवेंजर्स"), { y: 600, rotation: 8 }, -2, 0.42, "paper-slide", 1);
  draw("#s2u", T(2, "डूम्ज़डे"), 0.35);
  pop("#s2e", T(3, "एंडगेम"), 3);
  pop("#s2st", T(3, "सीक्वल"), 14);
  pop("#s2m", T(3, "मार्वल"), -4);
  const u = T(3, "उनतालीसवीं");
  js(`tl.fromTo("#s2b", { opacity: 1, scale: 0, rotation: -40 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.3, ease: sm("back.out(2)", 0.3), immediateRender: false }, ${mark(u - 0.15)});`); sfx(u - 0.15, "pop", 0.6);
  js(`count("#s2n", 1, 39, ${f2(u - 0.1)}, 0.6);`); [0, 1, 2, 3, 4].forEach(k => sfx(u - 0.1 + k * 0.1, "key-press", 0.3));
  pop("#s2bt", u + 0.45, 3);
}

/* ================= S3: the shock ================= */
const s3 = sheetWrap("s3w", "#EFE7D6", `
    <div id="s3rings" style="position:absolute; left:820px; top:-300px; width:1400px; height:1400px; border-radius:50%; background: repeating-radial-gradient(circle at 50% 50%, #D9352B 0 36px, #EFE7D6 36px 72px); opacity:0.9;"></div>
    <div id="s3in" style="position:absolute; inset:0;">
    ${news("s3nw", "Downey said he would only return if the Russo brothers also returned as directors.", 540, 470, 430, -4)}
    ${cut("s3rdj", "rdj14.png", 70, 150, 500)}
    ${tagE("s3n", "Robert Downey Jr.", 90, 90, "y", -2)}
    ${stampE("s3st", "ironman.jpg", "IRON MAN", 580, 120, "50% 25%")}
    ${tagE("s3ts", "Tony Stark · The Infinity Saga", 560, 380, "", 2)}
    ${cut("s3doom", "doom13.png", 1230, 170, 560)}
    ${t3d("s3t", "DOCTOR DOOM", 860, 28, 106)}
    ${tagE("s3vd", "Victor von Doom · ruler of Latveria", 1150, 600, "r", -2)}
    ${cut("s3fg", "feige.png", 760, 250, 330)}
    ${tagE("s3fgt", "Kevin Feige · Marvel Studios", 700, 210, "w", -3)}
    ${svgPaths(mk("s3a", "M 560 620 C 760 560, 980 520, 1180 470") + mk("s3ah", "M 1140 440 L 1185 470 L 1150 510"))}
    <div class="sheetw" id="s3q" style="left:230px; top:700px; width:1460px; height:330px; opacity:0; transform: rotate(-1deg);">
      <div class="sheet" style="background:#F4EFE6; clip-path:${torn(1460, 330, "ltrb", 10, 18)};"></div>
      <div class="serif" style="position:absolute; left:60px; top:40px; font-size:60px; white-space:nowrap;">“He played the most iconic hero.</div>
      <div id="s3q2" style="position:absolute; left:60px; top:130px; opacity:0;">
        <div id="s3hl" style="position:absolute; left:-12px; top:16px; width:1330px; height:64px; background:#F2C230; transform-origin:0 50%;"></div>
        <div class="serif" style="position:relative; font-size:60px; white-space:nowrap;">Let’s have him play the most iconic villain.”</div></div>
      <div class="tag sm" style="left:60px; top:245px; opacity:1;">Kevin Feige, Marvel Studios</div>
    </div>
    ${fillers("s3", [[1100, 980, "x"], [20, 40, "spark"], [600, 30, "scrap"], [1850, 40, "x"], [1870, 660, "dot"], [20, 640, "x"], [940, 380, "spark"], [40, 1000, "scrap"], [1760, 980, "x"], [520, 640, "dot"], [1000, 300, "x"], [1880, 300, "spark"], [700, 1010, "dot"], [300, 1000, "x"], [1620, 640, "scrap"], [20, 380, "dot"], [1460, 990, "spark"], [880, 120, "x"]])}
    </div>`);
{
  const t0 = B.s3;
  sheet("#s3w", t0, "y", H + 260);
  hide("#s2w", t0 + 0.5);
  drift("#s3in", t0, B.s4, 1.035, "900px 500px");
  js(`tl.fromTo("#s3rings", { scale: 0.3, rotation: 0 }, { scale: 1.2, rotation: 0, duration: ${f2(B.s4 - t0)}, ease: "power1.out", immediateRender: true }, ${f2(t0 + 0.2)});`);
  enter("#s3rdj", T(4, "रॉबर्ट"), { x: -800, rotation: -10 }, 0.45, "paper-slide", 0.9);
  enter("#s3nw", T(4, "रॉबर्ट") + 0.35, { y: 400, rotation: -12, end: -4 }, 0.36, "paper-flick", 0.5);
  pop("#s3n", T(4, "जूनियर"), -6);
  pop("#s3st", T(4, "आयरन"), 16);
  pop("#s3ts", T(4, "थे"), -4);
  draw("#s3a", T(4, "अब") - 0.1, 0.3); draw("#s3ah", T(4, "अब") + 0.18, 0.12, null);
  drop("#s3doom", T(4, "डॉक्टर"), { y: -1100, rotation: 18 }, 0, 0.42);
  slam("#s3t", T(4, "डूम"), -2);
  pop("#s3vd", T(4, "हैं"), 3);
  js(`tl.to(["#s3st", "#s3ts"], { y: -420, opacity: 0, duration: 0.3, ease: sm("power2.in", 0.3) }, ${f2(T(5, "केविन") - 0.15)});`);
  enter("#s3fg", T(5, "केविन"), { y: 800, rotation: 8 }, 0.42, "paper-slide", 0.8);
  pop("#s3fgt", T(5, "फ़ाइगी"), 4);
  drop("#s3q", T(5, "हीरो") - 0.35, { y: 500, rotation: 5 }, -1, 0.42, "paper-slide", 1);
  const v = T(5, "विलन");
  js(`tl.set("#s3q2", { opacity: 1 }, ${mark(v - 0.45)});`);
  js(`tl.fromTo("#s3hl", { scaleX: 0 }, { scaleX: 1, duration: 0.35, ease: "power2.out", immediateRender: true }, ${mark(v - 0.2)});`); sfx(v - 0.2, "marker", 0.5);
  js(`tl.to("#cam", { scale: 1.04, transformOrigin: "960px 860px", duration: ${f2(Math.min(0.6, B.s4 - 0.1 - (v - 0.2)))}, ease: "power2.inOut" }, ${f2(v - 0.2)});`);
  js(`tl.to("#cam", { scale: 1, duration: 0.35, ease: "power3.inOut" }, ${f2(B.s4 - 0.1)});`);
}

/* ================= S4: eye dive (the mask; his eyes) ================= */
const FX = 1000, FY = 40, FS = 1000 / 1500;
const EYEP = [Math.round(FX + 615 * FS), Math.round(FY + 670 * FS)];
const EW = 240, EH = 160, ES = 0.12, PUP = [967 * ES, 967 * ES], PR = 260 * ES, ZS = 60;
const s4 = `<div class="sheetw" id="s4w" style="display:none; left:-90px; top:-90px; width:${W + 180}px; height:${H + 180}px;">
    <div class="sheet" style="clip-path:${torn(W + 180, H + 180, "ltrb", 28, 26)}; overflow:hidden; background: radial-gradient(60% 75% at 64% 42%, #EDE5D3 0%, #CFC5B0 45%, #1A1816 100%);">
      <div id="zE" style="position:absolute; left:90px; top:90px; width:${W}px; height:${H}px;">
        <div class="ht" id="faceP" style="left:${FX}px; top:${FY}px; width:${Math.round(1200 * FS)}px; height:${Math.round(1500 * FS)}px; --ht-b:0.8; clip-path:${torn(Math.round(1200 * FS), Math.round(1500 * FS), "ltrb", 14, 20)};"><img src="${IMG("face.jpg")}" alt="" /></div>
        <div id="eyeW" style="position:absolute; left:${EYEP[0] - EW / 2}px; top:${EYEP[1] - EH / 2}px; width:${EW}px; height:${EH}px; opacity:0;">
          <div style="position:absolute; inset:-9px; border-radius:50%; background:#D9352B;"></div>
          <div style="position:absolute; inset:-5px; border-radius:50%; background:#F4EFE6;"></div>
          <div style="position:absolute; inset:0; border-radius:50%; overflow:hidden; background:#000;">
            <img src="${IMG("eye.jpg")}" style="position:absolute; width:${2000 * ES}px; left:${EW / 2 - PUP[0]}px; top:${EH / 2 - PUP[1]}px; filter: grayscale(1) contrast(1.35) brightness(1.05);" alt="" />
            <div id="preel" style="position:absolute; left:${EW / 2 - PR}px; top:${EH / 2 - PR}px; width:${PR * 2}px; height:${PR * 2}px; border-radius:50%; overflow:hidden; opacity:0; background:#fff;"><img src="${IMG("reelsq.jpg")}" style="width:100%; display:block; filter: grayscale(1) contrast(1.2);" alt="" /></div>
          </div>
        </div>
        ${svgPaths(mk("eyeMk", `M ${EYEP[0] - 170} ${EYEP[1] + 10} C ${EYEP[0] - 175} ${EYEP[1] - 130}, ${EYEP[0] + 175} ${EYEP[1] - 135}, ${EYEP[0] + 172} ${EYEP[1]} C ${EYEP[0] + 170} ${EYEP[1] + 130}, ${EYEP[0] - 150} ${EYEP[1] + 135}, ${EYEP[0] - 176} ${EYEP[1] - 20}`))}
      </div>
      <div id="s4txt" style="position:absolute; left:90px; top:90px; width:${W}px; height:${H}px;">
        ${stampE("s4st", "doom13.jpg", "DOOM", 120, 90, "50% 18%")}
        ${stampE("s4st2", "doom11.jpg", "LATVERIA", 340, 130, "45% 10%")}
        <div class="serif" id="s4h" style="position:absolute; left:120px; top:400px; font-size:104px; line-height:1; color:#F4EFE6; opacity:0; white-space:nowrap;">Behind the mask,</div>
        <div class="serif" id="s4h2" style="position:absolute; left:120px; top:520px; font-size:104px; line-height:1; color:#F2C230; opacity:0; white-space:nowrap;">only his eyes.</div>
        ${tagE("s4t1", "Doom wears a mask all film long", 126, 680, "", -1)}
        ${tagE("s4t2", "Downey acts with his eyes", 126, 742, "y", 1)}
        ${fillers("s4", [[620, 900, "x"], [80, 940, "spark"], [880, 160, "x"], [560, 120, "scrap"], [900, 640, "dot"], [300, 900, "x"]])}
      </div>
    </div></div>`;
{
  const t0 = B.s4;
  sheet("#s4w", t0, "x", -(W + 260));
  hide("#s3w", t0 + 0.5);
  js(`tl.fromTo("#faceP", { y: 760, rotation: 8 }, { y: 0, rotation: 0, duration: 0.45, ease: sm("back.out(1.3)", 0.45), immediateRender: true }, ${mark(t0 + 0.2)});`); sfx(t0 + 0.45, "paper-tap", 0.9);
  const m = T(6, "मास्क");
  js(`tl.fromTo("#s4h", { opacity: 0, x: -80 }, { opacity: 1, x: 0, duration: 0.3, ease: sm("power3.out", 0.3), immediateRender: false }, ${mark(m)});`); sfx(m, "paper-slide", 0.7);
  pop("#s4st", m + 0.3, -14);
  pop("#s4t1", T(6, "पीछे"), -3);
  pop("#s4st2", T(6, "डाउनी"), 12);
  js(`tl.fromTo("#zE", { scale: 1 }, { scale: 1.08, transformOrigin: "${EYEP[0]}px ${EYEP[1]}px", duration: ${f2(DIVE0 - t0 - 0.31)}, ease: "power1.inOut", immediateRender: true }, ${f2(t0 + 0.3)});`);
  const s = T(6, "सिर्फ़"), e = T(6, "आँखों");
  js(`tl.fromTo("#eyeW", { opacity: 1, scale: 0, rotation: -25 }, { opacity: 1, scale: 1, rotation: -4, duration: 0.3, ease: sm("back.out(2.2)", 0.3), immediateRender: false }, ${mark(s)});`); sfx(s, "paper-tap", 1);
  js(`tl.fromTo("#s4h2", { opacity: 0, x: -80 }, { opacity: 1, x: 0, duration: 0.3, ease: sm("power3.out", 0.3), immediateRender: false }, ${mark(e - 0.05)});`); sfx(e - 0.05, "paper-slide", 0.6);
  draw("#eyeMk", e, 0.3);
  pop("#s4t2", e + 0.25, 3);
  js(`tl.to("#s4txt", { opacity: 0, x: -220, duration: 0.3, ease: "power2.in" }, ${f2(DIVE0 + 0.1)});`);
  js(`tl.to("#eyeMk", { opacity: 0, duration: 0.15 }, ${f2(DIVE0)});`);
  js(`tl.fromTo("#zE", { scale: 1.08, x: 0, y: 0 }, { scale: ${ZS}, x: ${960 - EYEP[0]}, y: ${540 - EYEP[1]}, transformOrigin: "${EYEP[0]}px ${EYEP[1]}px", duration: ${f2(DIVE1 - DIVE0)}, ease: "expo.in", immediateRender: false }, ${mark(DIVE0)});`); sfx(DIVE0 - 0.05, "riser", 0.9);
  js(`tl.to("#eyeW", { rotation: 0, duration: 1.0, ease: "power2.in" }, ${f2(DIVE0 + 0.05)});`);
  js(`tl.fromTo("#preel", { opacity: 0, rotation: 0 }, { opacity: 1, rotation: 90, duration: 0.6, ease: "power1.in", immediateRender: false }, ${mark(DIVE1 - 0.85)});`);
  js(`tl.to("#preel", { rotation: 220, duration: 0.9, ease: "none" }, ${f2(DIVE1 - 0.24)});`);
}

/* ================= S5: map (directors, where it was filmed) ================= */
const MAP = readFileSync(new URL("./assets/map.svg", import.meta.url), "utf8").replace("<svg ", '<svg id="mapsvg" style="position:absolute; left:0; top:0;" ');
const PW = [1229.4, 393.7], BH = [1696.5, 698.6];
const pinE = (id, [x, y]) => `<div class="pin" id="${id}" style="left:${x - 15}px; top:${y - 15}px; background:#D9352B;"></div>`;
const routeD = `M ${PW[0]} ${PW[1]} Q ${(PW[0] + BH[0]) / 2 + 160} ${(PW[1] + BH[1]) / 2 - 170} ${BH[0]} ${BH[1]}`;
const s5 = sheetWrap("s5w", "#2F5BB7", `
    <div id="mapcam" style="position:absolute; inset:0;">
      ${MAP}
      <svg width="${W}" height="${H}" style="position:absolute; inset:0; overflow:visible;"><defs><mask id="r1m" maskUnits="userSpaceOnUse"><path id="r1" d="${routeD}" stroke="#fff" stroke-width="18" fill="none" /></mask></defs><path d="${routeD}" stroke="#D9352B" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 14" fill="none" mask="url(#r1m)" /></svg>
      ${pinE("s5p1", PW)} ${pinE("s5p2", BH)}
    </div>
    <div id="s5in" style="position:absolute; inset:0;">
    ${tagE("s5pw", "Pinewood Studios, England", 1050, 300, "", -2)}
    ${stampE("s5st", "pinewood.jpg", "PINEWOOD", 980, 430, "50% 60%")}
    ${tagE("s5bh", "Bahrain", 1590, 760, "", 2)}
    ${tagE("s5f", "Filmed April – September 2025", 1260, 160, "y", -2)}
    ${t3d("s5t", "THE RUSSO BROTHERS", 50, 30, 104)}
    ${tagE("s5d", "Anthony & Joe Russo · directors", 70, 200, "y", -2)}
    ${cut("s5r", "russo.png", 40, 560, 820)}
    ${tagE("s5iw", "Avengers: Infinity War (2018)", 70, 290, "", 2)}
    ${tagE("s5eg", "Avengers: Endgame (2019)", 70, 352, "r", -2)}
    ${stampE("s5st2", "clapper.jpg", "2025", 1620, 250, "50% 40%")}
    ${fillers("s5", [[880, 460, "x"], [640, 470, "spark"], [1820, 520, "x"], [900, 960, "scrap"], [1500, 960, "dot"], [1840, 960, "x"], [600, 80, "spark"], [1350, 560, "x"], [1100, 640, "dot"], [700, 980, "x"], [1880, 160, "spark"], [1180, 900, "x"], [400, 470, "dot"], [1600, 420, "x"], [80, 470, "scrap"], [1000, 220, "spark"]])}
    </div>`);
{
  const t0 = B.s5;
  sheet("#s5w", t0, "y", -(H + 260));
  hide("#s4w", t0 + 0.5);
  js(`tl.fromTo("#mapcam", { scale: 1.12 }, { scale: 1.0, transformOrigin: "1300px 520px", duration: ${f2(B.s6 - t0)}, ease: "power1.out", immediateRender: true }, ${f2(t0)});`);
  drift("#s5in", t0, B.s6, 1.03, "500px 600px");
  pop("#s5d", Math.max(t0 + 0.3, T(7, "डायरेक्टर")), -4);
  enter("#s5r", T(7, "रूसो") - 0.1, { y: 700, rotation: 6 }, 0.42, "paper-slide", 0.9);
  slam("#s5t", T(7, "ब्रदर्स"), -2);
  pop("#s5iw", T(7, "इन्फ़िनिटी"), 4);
  pop("#s5eg", T(7, "एंडगेम"), -4);
  pop("#s5f", T(8, "शूटिंग"), 4);
  pop("#s5st2", T(8, "शूटिंग") + 0.35, -12);
  js(`pop("#s5p1", ${mark(T(8, "इंग्लैंड"))});`); sfx(T(8, "इंग्लैंड"), "pop", 0.6);
  pop("#s5pw", T(8, "इंग्लैंड") + 0.15, -3);
  pop("#s5st", T(8, "इंग्लैंड") + 0.45, 10);
  js(`drawRoute("r1", ${mark(T(8, "और"))}, 0.6);`); sfx(T(8, "और"), "marker", 0.5);
  js(`pop("#s5p2", ${mark(T(8, "बहरीन"))});`); sfx(T(8, "बहरीन"), "pop", 0.6);
  pop("#s5bh", T(8, "बहरीन") + 0.15, 3);
}

/* ================= S6: three universes, one villain ================= */
const uniCard = (id, x, rot, bg, head, inner) => `<div class="sheetw" id="${id}" style="left:${x}px; top:230px; width:400px; height:560px; opacity:0; transform: rotate(${rot}deg);">
    <div class="sheet" style="background:${bg}; clip-path:${torn(400, 560, "ltrb", 10, 18)};"></div>
    <div class="tag" style="left:24px; top:26px; opacity:1;">${head}</div>${inner}</div>`;
const s6 = sheetWrap("s6w", "#1F1D1B", `
    <div id="s6in" style="position:absolute; inset:0;">
    <div id="s6rings" style="position:absolute; left:1240px; top:-80px; width:900px; height:900px; border-radius:50%; opacity:0; background: repeating-conic-gradient(from 0deg, #D9352B 0deg 15deg, #2F5BB7 15deg 30deg, #F2C230 30deg 45deg); clip-path: circle(50%);"></div>
    <div id="s6hole" style="position:absolute; left:1440px; top:120px; width:500px; height:500px; border-radius:50%; background:#1F1D1B; opacity:0; border:10px solid #F4EFE6;"></div>
    ${news("s6nw", "Amidst the collapse of the multiverse, heroes from three universes converge to face Doctor Doom.", 1330, 690, 520, 3)}
    ${t3d("s6t", "3 UNIVERSES", 60, 30, 130)}
    ${uniCard("s6c1", 60, -3, "#F4EFE6", "Earth-616", `${cut("s6cap", "cap.png", 30, 90, 180)}${cut("s6thor", "thor.png", 200, 100, 170)}`)}
    ${uniCard("s6c2", 500, 2, "#2F5BB7", "Earth-828", `<div class="paint" id="s6p4" style="left:110px; top:110px; font-size:300px; color:#F4EFE6;">4</div>`)}
    ${uniCard("s6c3", 940, -2, "#F2C230", "Earth-10005", `<div class="paint" id="s6px" style="left:105px; top:110px; font-size:300px; color:#141210;">X</div>`)}
    ${tagE("s6a", "Avengers", 110, 720, "r", -3)}
    ${tagE("s6f", "Fantastic Four", 540, 730, "", 2)}
    ${tagE("s6x", "X-Men", 1010, 724, "", -2)}
    ${tagE("s6face", "…converge to face Doctor Doom", 70, 900, "y", -1)}
    ${svgPaths(mk("s6a1", "M 330 230 C 600 120, 1150 100, 1440 260", "stroke-width:9;") + mk("s6a2", "M 760 240 C 950 160, 1220 170, 1440 300", "stroke-width:9;") + mk("s6a3", "M 1240 330 C 1320 300, 1380 300, 1440 330", "stroke-width:9;"))}
    ${cut("s6doom", "doom11.png", 1430, 120, 340)}
    <div class="sign r" id="s6vs" style="left:1460px; top:30px; transform: rotate(4deg);">VS</div>
    ${cut("s6ev", "evans.png", 1120, 470, 520)}
    ${tagE("s6evn", "Chris Evans", 1180, 420, "w", -3)}
    ${tagE("s6sr", "as Steve Rogers", 1440, 870, "y", 2)}
    <div class="sign" id="s6bk" style="left:1500px; top:950px; transform: rotate(-3deg);">HE’S BACK</div>
    ${fillers("s6", [[1360, 60, "x"], [880, 40, "spark"], [30, 990, "x"], [740, 960, "scrap"], [1040, 900, "dot"], [1850, 400, "x"], [470, 860, "x"], [1340, 800, "spark"], [1860, 980, "x"], [20, 240, "scrap"], [1200, 30, "dot"], [920, 860, "x"], [300, 990, "spark"], [1880, 640, "dot"], [980, 1000, "x"], [1700, 40, "scrap"], [470, 40, "x"], [1080, 360, "dot"]])}
    </div>`);
{
  const t0 = B.s6;
  sheet("#s6w", t0, "y", -(H + 260));
  hide("#s5w", t0 + 0.5);
  drift("#s6in", t0, B.s7, 1.035, "800px 500px");
  slam("#s6t", T(9, "तीन"), -2);
  js(`tl.fromTo("#s6rings", { opacity: 1, scale: 0, rotation: 0 }, { opacity: 1, scale: 1, rotation: 90, duration: 0.5, ease: sm("back.out(1.4)", 0.5), immediateRender: false }, ${mark(T(9, "तीन") + 0.3)});`); sfx(T(9, "तीन") + 0.3, "whoosh", 0.4);
  js(`tl.to("#s6rings", { rotation: 720, duration: ${f2(B.s7 - T(9, "तीन") - 0.8)}, ease: "none" }, ${f2(T(9, "तीन") + 0.8)});`);
  js(`tl.fromTo("#s6hole", { opacity: 1, scale: 0 }, { opacity: 1, scale: 1, duration: 0.35, ease: sm("back.out(1.6)", 0.35), immediateRender: false }, ${mark(T(9, "तीन") + 0.6)});`);
  js(`tl.fromTo("#s6hole", { scale: 1 }, { scale: 1.25, duration: ${f2(B.s7 - T(9, "तीन") - 1.0)}, ease: "sine.inOut", immediateRender: false }, ${f2(T(9, "तीन") + 1.0)});`);
  enter("#s6nw", T(9, "हीरो"), { x: 700, rotation: 12, end: 3 }, 0.36, "paper-flick", 0.5);
  const u = T(9, "यूनिवर्स");
  drop("#s6c1", u - 0.1, { y: 800, rotation: 10 }, -3, 0.4, "paper-slide", 0.8);
  drop("#s6c2", u + 0.25, { y: 800, rotation: -8 }, 2, 0.4, "paper-slide", 0.8);
  drop("#s6c3", u + 0.6, { y: 800, rotation: 8 }, -2, 0.4, "paper-slide", 0.8);
  pop("#s6face", T(9, "आएँगे"), -3);
  const a = T(10, "एवेंजर्स");
  enter("#s6cap", a, { y: -500, rotation: -10 }, 0.35, "paper-tap", 0.7);
  enter("#s6thor", a + 0.2, { y: -500, rotation: 10 }, 0.35, null);
  pop("#s6a", a + 0.3, -6);
  const ff = T(10, "फ़ैंटास्टिक");
  js(`tl.fromTo("#s6p4", { opacity: 0, scale: 1.5 }, { opacity: 1, scale: 1, duration: 0.2, ease: "power2.out", immediateRender: false }, ${mark(ff)});`); sfx(ff, "marker", 0.6);
  pop("#s6f", ff + 0.3, 4);
  const xm = T(10, "एक्स");
  js(`tl.fromTo("#s6px", { opacity: 0, scale: 1.5 }, { opacity: 1, scale: 1, duration: 0.2, ease: "power2.out", immediateRender: false }, ${mark(xm)});`); sfx(xm, "marker", 0.6);
  pop("#s6x", xm + 0.3, -4);
  const dm = T(10, "डूम");
  drop("#s6doom", dm - 0.15, { y: -1000, rotation: -15 }, 0, 0.38);
  draw("#s6a1", T(10, "ख़िलाफ़") - 0.15, 0.3); draw("#s6a2", T(10, "ख़िलाफ़") + 0.05, 0.25, null); draw("#s6a3", T(10, "ख़िलाफ़") + 0.2, 0.2, null);
  slam("#s6vs", T(10, "ख़िलाफ़") + 0.25, 4);
  enter("#s6ev", T(11, "क्रिस"), { y: 700, rotation: 8 }, 0.42, "paper-slide", 0.9);
  pop("#s6evn", T(11, "इवांस"), -6);
  pop("#s6sr", T(11, "रॉजर्स"), 4);
  js(`tl.fromTo("#s6bk", { opacity: 0, y: 260, rotation: -3 }, { opacity: 1, y: 0, rotation: -3, duration: 0.32, ease: sm("back.out(1.8)", 0.32), immediateRender: false }, ${mark(T(11, "लौट"))});`); sfx(T(11, "लौट"), "paper-tap", 0.9);
}

/* ================= S7: the numbers ================= */
const s7 = sheetWrap("s7w", "#ECE4D4", `
    <img src="${IMG("intuit.jpg")}" style="position:absolute; left:-60px; top:-60px; width:2100px; opacity:0.13; mix-blend-mode:multiply; filter:grayscale(1);" alt="" />
    <div id="s7in" style="position:absolute; inset:0;">
    <div id="s7grid" class="grid" style="left:600px; top:40px; width:780px; height:520px; transform: rotate(2deg); clip-path:${torn(780, 520, "ltrb", 10, 18)};"></div>
    ${taped("s7cl", "clapper.jpg", 70, 80, 440, 330, -4, "Final trailer", "50% 40%")}
    ${tagE("s7ft", "the final trailer", 90, 500, "", -3)}
    <div class="serif" id="s7n" style="position:absolute; left:640px; top:20px; font-size:300px; line-height:1.05; opacity:0;">563</div>
    ${tagE("s7mv", "million views", 660, 360, "y", -2)}
    ${tagE("s7h", "in its first 24 hours", 660, 422, "", 1)}
    ${tagE("s7src", "according to WaveMetrix", 1010, 490, "w sm", 2)}
    ${svgPaths(mk("s7c", "M 640 210 C 620 60, 1120 30, 1180 170 C 1230 300, 780 360, 650 250"))}
    ${stampE("s7st", "intuit.jpg", "PREMIERE · DEC 14", 1560, 60, "40% 50%")}
    ${tagE("s7la", "Intuit Dome, Los Angeles", 1460, 330, "r", -3)}
    ${news("s7n1", "The final trailer became the most-viewed Disney trailer in history.", 60, 640, 600, -3)}
    ${news("s7n2", "Doomsday received over $100 million in pre-sales.", 720, 820, 520, 2)}
    ${taped("s7dome", "intuit.jpg", 1320, 640, 460, 260, 4, "World premiere · Dec 14", "50% 50%")}
    ${t3d("s7t", "BOX OFFICE", 70, 640, 130)}
    <div class="sheetw" id="s7card" style="left:930px; top:620px; width:920px; height:380px; opacity:0; transform: rotate(-1.5deg);">
      <div class="sheet" style="background:#F4EFE6; clip-path:${torn(920, 380, "ltrb", 10, 18)};"></div>
      <div class="serif" style="position:absolute; left:50px; top:40px; font-size:140px; line-height:1; white-space:nowrap;">$<span id="s7m">0</span> million+</div>
      ${svgPaths(mk("s7u", "M 50 230 C 300 215, 600 225, 860 210"))}
    </div>
    ${tagE("s7ps", "in pre-sales", 990, 900, "y", -2)}
    ${tagE("s7bo", "box office", 110, 860, "r", 3)}
    ${fillers("s7", [[560, 560, "x"], [1840, 520, "spark"], [30, 590, "scrap"], [1480, 560, "dot"], [880, 1000, "x"], [400, 980, "spark"], [1860, 990, "x"], [1300, 400, "scrap"], [30, 30, "x"], [520, 40, "dot"], [1180, 580, "x"], [1880, 300, "dot"], [700, 600, "spark"], [30, 960, "x"], [1420, 30, "scrap"], [1140, 40, "x"], [880, 560, "dot"], [30, 440, "spark"]])}
    </div>`);
{
  const t0 = B.s7;
  sheet("#s7w", t0, "x", -(W + 260));
  hide("#s6w", t0 + 0.5);
  drift("#s7in", t0, B.s8, 1.035, "960px 400px");
  enter("#s7grid", t0 + 0.25, { x: 900, rotation: 14, end: 2 }, 0.4, "paper-flick", 0.5);
  drop("#s7cl", T(12, "फ़ाइनल"), { y: -800, rotation: -18 }, -4);
  pop("#s7ft", T(12, "ट्रेलर"), -6);
  pop("#s7h", T(12, "चौबीस"), 4);
  enter("#s7n1", T(12, "को"), { x: -700, rotation: -10, end: -3 }, 0.36, "paper-flick", 0.5);
  enter("#s7n2", T(12, "घंटों"), { y: 400, rotation: 10, end: 2 }, 0.36, "paper-flick", 0.5);
  drop("#s7dome", T(12, "में", 1) + 0.1, { y: 700, rotation: 12 }, 4);
  const p = T(12, "पाँच");
  js(`tl.set("#s7n", { opacity: 1 }, ${mark(p - 0.1)});`);
  js(`count("#s7n", 0, 563, ${f2(p - 0.1)}, 1.0);`); for (let k = 0; k < 9; k++) sfx(p - 0.1 + k * 0.1, "key-press", 0.3);
  js(`tl.fromTo("#s7n", { scale: 1.12 }, { scale: 1, transformOrigin: "0% 50%", duration: 0.25, ease: "back.out(2)", immediateRender: false }, ${f2(p + 0.9)});`); sfx(p + 0.9, "paper-tap", 1);
  pop("#s7mv", T(12, "मिलियन"), -4);
  draw("#s7c", T(12, "व्यूज़"), 0.35);
  pop("#s7src", T(12, "मिले"), 3);
  pop("#s7st", T(12, "मिले") + 0.35, -12);
  pop("#s7la", L(12).end + 0.15, 3);
  slam("#s7t", T(13, "बॉक्स"), -2);
  pop("#s7bo", T(13, "पर"), 4);
  drop("#s7card", T(13, "बुकिंग") - 0.2, { y: 500, rotation: 6 }, -1.5, 0.42, "paper-slide", 1);
  const s = T(13, "सौ");
  js(`count("#s7m", 0, 100, ${mark(s)}, 0.6);`); for (let k = 0; k < 6; k++) sfx(s + k * 0.1, "key-press", 0.3);
  draw("#s7u", T(13, "डॉलर"), 0.35);
  pop("#s7ps", T(13, "पार"), -3);
}

/* ================= S8: the countdown ================= */
const s8 = sheetWrap("s8w", "#2A1614", `
    <div id="s8in" style="position:absolute; inset:0;">
    <div id="s8rays" style="position:absolute; left:-460px; top:-920px; width:2600px; height:2600px; border-radius:50%; background: repeating-conic-gradient(from 0deg at 50% 50%, #3A1C18 0deg 9deg, #2A1614 9deg 18deg); opacity:0.9;"></div>
    <div id="s8clk" style="position:absolute; left:80px; top:150px; width:760px; height:760px; border-radius:50%; overflow:hidden; border:14px solid #F4EFE6; outline: 8px solid #D9352B; box-shadow: 0 30px 50px rgba(0,0,0,0.5); opacity:0;">
      <img id="s8ci" src="${IMG("clock.jpg")}" style="position:absolute; left:-80px; top:-260px; width:920px; filter: grayscale(1) contrast(1.2) brightness(1.15);" alt="" /></div>
    <div id="s8cnt" class="t3d" style="left:250px; top:390px; width:420px; text-align:center; font-size:240px;">10</div>
    ${t3d("s8t", "18.12.2026", 900, 120, 160)}
    ${tagE("s8cd", "the trailers’ countdown clock", 910, 360, "y", -2)}
    ${tagE("s8us", "US release · Phase Six of the MCU", 910, 424, "w", 2)}
    ${news("s8nw", "A common element of the teasers and trailers is a clock counting down to the film's release.", 930, 530, 560, -3)}
    <div class="sign r" id="s8end" style="left:1000px; top:760px; transform: rotate(-4deg); font-size:84px;">TIME’S UP</div>
    ${fillers("s8", [[860, 60, "x"], [1800, 260, "spark"], [40, 40, "scrap"], [1700, 880, "x"], [860, 960, "dot"], [1560, 620, "spark"], [40, 960, "x"]])}
    </div>`);
{
  const t0 = B.s8;
  sheet("#s8w", t0, "y", H + 260);
  hide("#s7w", t0 + 0.5);
  js(`tl.fromTo("#s8rays", { rotation: 0 }, { rotation: 40, duration: ${f2(B.s9 - t0 + 0.5)}, ease: "none", immediateRender: true }, ${f2(t0)});`);
  js(`tl.fromTo("#s8clk", { opacity: 1, scale: 0.2, rotation: -90 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.45, ease: sm("back.out(1.4)", 0.45), immediateRender: false }, ${mark(t0 + 0.2)});`); sfx(t0 + 0.4, "paper-tap", 0.9);
  js(`tl.fromTo("#s8ci", { rotation: 0 }, { rotation: -25, duration: ${f2(B.s9 - t0)}, ease: "none", immediateRender: true }, ${f2(t0)});`);
  slam("#s8t", T(14, "अठारह"), -2);
  pop("#s8us", T(14, "दिसंबर") + 0.1, 3);
  const c = T(14, "काउंटडाउन"), e = T(14, "ख़त्म");
  pop("#s8cd", c, -4);
  js(`tl.set("#s8cnt", { opacity: 1 }, ${mark(c - 0.1)});`);
  js(`count("#s8cnt", 10, 0, ${f2(c - 0.1)}, ${f2(e - c + 0.1)});`); for (let k = 0; k < 8; k++) sfx(c + k * ((e - c) / 8), "key-press", 0.35);
  enter("#s8nw", c + 0.35, { y: 300, rotation: -12, end: -3 }, 0.36, "paper-flick", 0.5);
  js(`tl.fromTo("#s8cnt", { scale: 1.3 }, { scale: 1, duration: 0.25, ease: "back.out(2)", immediateRender: false }, ${f2(e)});`);
  js(`tl.fromTo("#s8end", { opacity: 0, y: 260, rotation: -4 }, { opacity: 1, y: 0, rotation: -4, duration: 0.32, ease: sm("back.out(1.8)", 0.32), immediateRender: false }, ${mark(e + 0.1)});`); sfx(e + 0.1, "paper-tap", 1);
  js(`tl.to("#cam", { scale: 1.05, transformOrigin: "450px 540px", duration: 0.5, ease: "power2.inOut" }, ${f2(e)});`);
  js(`tl.to("#cam", { scale: 1, duration: 0.35, ease: "power3.inOut" }, ${f2(B.s9 - 0.1)});`);
}

/* ================= S9: the closer ================= */
const s9 = sheetWrap("s9w", "#EFE7D6", `
    <div id="s9rings" style="position:absolute; left:-400px; top:-200px; width:1500px; height:1500px; border-radius:50%; background: repeating-radial-gradient(circle at 50% 50%, #D9352B 0 36px, #EFE7D6 36px 72px); opacity:0.9;"></div>
    <div id="s9in" style="position:absolute; inset:0;">
    <div id="s9half" style="position:absolute; left:960px; top:0; width:960px; height:1080px; background:#1F1D1B; clip-path:${torn(960, 1080, "l", 30, 24)};"></div>
    ${cut("s9doom", "doom13.png", 170, 90, 560)}
    ${cut("s9rdj", "rdj12.png", 1180, 120, 560)}
    ${tagE("s9av", "the Avengers", 120, 60, "", -3)}
    ${tagE("s9vs", "face", 820, 470, "r", 2)}
    ${svgPaths(mk("s9c", "M 1290 500 C 1240 250, 1700 200, 1730 450 C 1760 700, 1340 760, 1290 540", "stroke:#F2C230; stroke-width:9;") + mk("s9x", "M 1480 850 C 1540 838, 1600 842, 1640 830"))}
    ${tagE("s9h", "HERO", 1500, 800, "y", -3)}
    <div class="sheetw" id="s9card" style="z-index:5; left:500px; top:640px; width:920px; height:390px; opacity:0; transform: rotate(-2deg);">
      <div class="sheet" style="background:#F4EFE6; clip-path:${torn(920, 340, "ltrb", 10, 18)};"></div>
      <img src="${IMG("logo.png")}" style="position:absolute; left:110px; top:24px; width:700px;" alt="" />
      <div class="tag" style="left:250px; top:318px; opacity:1; transform: rotate(1deg);">In cinemas · 18 December 2026</div>
    </div>
    ${fillers("s9", [[880, 60, "x"], [60, 900, "spark"], [1850, 60, "x"], [1880, 720, "scrap"], [1840, 560, "dot"], [40, 520, "x"], [1080, 60, "spark"], [400, 1000, "x"], [700, 40, "dot"], [1860, 340, "x"], [40, 260, "spark"], [1880, 980, "x"], [180, 980, "dot"], [60, 700, "x"], [1450, 1000, "spark"], [1120, 460, "dot"]])}
    </div>`);
{
  const t0 = B.s9;
  sheet("#s9w", t0, "x", W + 260);
  hide("#s8w", t0 + 0.5);
  drift("#s9in", t0, DUR, 1.04, "960px 600px");
  js(`tl.fromTo("#s9rings", { scale: 0.3 }, { scale: 1.15, duration: ${f2(DUR - t0)}, ease: "power1.out", immediateRender: true }, ${f2(t0 + 0.1)});`);
  js(`tl.fromTo("#s9half", { x: 1000 }, { x: 0, duration: 0.42, ease: sm("power3.out", 0.42), immediateRender: true }, ${mark(t0 + 0.25)});`); sfx(t0 + 0.25, "paper-slide", 0.8);
  pop("#s9av", T(15, "एवेंजर्स"), -6);
  drop("#s9doom", T(15, "एवेंजर्स") + 0.3, { x: -800, rotation: -12 }, 0);
  pop("#s9vs", T(15, "सामने"), 6);
  enter("#s9rdj", T(15, "वही") - 0.1, { x: 800, rotation: 10 }, 0.42, "paper-slide", 0.9);
  draw("#s9c", T(15, "चेहरा"), 0.4);
  pop("#s9h", T(15, "हीरो"), -6);
  draw("#s9x", T(15, "माना") + 0.05, 0.25);
  drop("#s9card", L(15).end + 0.05, { y: 600, rotation: 8 }, -2, 0.42, "paper-slide", 1.1);
  sfx(L(15).end + 0.4, "paper-tap", 1);
}

/* ================= fillers: keep something new arriving at least every 0.4 s ================= */
const sceneOf = (t) => SCENES.find(([, a, b]) => t >= a && t < b);
{
  const MAXGAP = 0.4;
  let guard = 0;
  for (;;) {
    const ts = [...new Set(ENT.map((t) => +t.toFixed(3)))].sort((a, b) => a - b);
    let gap = null;
    for (let i = 0; i < ts.length - 1; i++) if (ts[i + 1] - ts[i] > MAXGAP) { gap = [ts[i], ts[i + 1]]; break; }
    if (!gap && ts[0] > MAXGAP) gap = [0, ts[0]];
    if (!gap && DUR - ts.at(-1) > 1.0) gap = [ts.at(-1), DUR - 0.3];   // final card holds for reading at the very end
    if (!gap || ++guard > 400) break;
    const t = +(gap[0] + Math.min(0.36, (gap[1] - gap[0]) / 2)).toFixed(3);
    const sc = sceneOf(t); if (!sc) break;
    const F = FILL[sc[0]];
    if (!F || F.used >= F.spots.length) {   // out of pieces: a small camera nudge still counts as a new move
      js(`tl.fromTo("#cam", { rotation: 0 }, { rotation: ${(guard % 2 ? 0.6 : -0.6)}, duration: 0.12, ease: "power1.inOut", yoyo: true, repeat: 1, immediateRender: false }, ${mark(t)});`);
      continue;
    }
    const [x, y, kind] = F.spots[F.used], id = `${sc[0]}f${F.used}`, c = PAL[F.used % 3];
    F.html.push(kind === "x" ? xmark(id, x, y) : kind === "spark" ? spark(id, x, y) : kind === "dot" ? dotc(id, x, y, 56 + (F.used % 3) * 12, c) : scrap(id, x, y, 90 + (F.used % 4) * 15, 46, PAL[(F.used + 1) % 4], (F.used % 2 ? 8 : -10)));
    js(`pop("#${id}", ${mark(t)}, ${F.used % 2 ? 30 : -30});`); sfx(t, kind === "x" ? "paper-tap" : "paper-flick", 0.3);
    F.used++;
  }
}

/* ================= page ================= */
let body = [s1, s2, s3, s4, s5, s6, s7, s8, s9].join("\n");
for (const [k, F] of Object.entries(FILL)) body = body.replace(`@@FILL_${k}@@`, F.html.join(""));

const html = `<!doctype html>
<html lang="en" data-resolution="landscape">
<head>
  <meta charset="UTF-8" /><meta name="viewport" content="width=${W}, height=${H}" />
  ${FONTS}
  <style>${CSS}
    html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #1F1D1B; }
    .grid { position:absolute; background:#F1ECE0; opacity:0; background-image: linear-gradient(rgba(60,90,140,0.28) 1.5px, transparent 1.5px), linear-gradient(90deg, rgba(60,90,140,0.28) 1.5px, transparent 1.5px); background-size: 34px 34px; }
    .photo { position:absolute; padding:18px 18px 64px; background:#F4EFE6; opacity:0; box-shadow: 0 22px 40px rgba(0,0,0,0.32); }
    .photo > div:first-child { filter: grayscale(1) contrast(1.18) sepia(0.18); }
    .photo .cap { position:absolute; left:22px; bottom:14px; font-family:'Permanent Marker',cursive; font-size:32px; color:#3A3530; white-space:nowrap; }
    .tape { position:absolute; width:150px; height:44px; background:rgba(235,225,190,0.82); }
    .sign.r { background:#D9352B; }
    .t3d.red { color:#D9352B; }
    .news { width:auto; }
  </style>
</head>
<body>
  ${DEFS}
  <div id="root" data-composition-id="main" data-start="0" data-duration="${DUR}" data-width="${W}" data-height="${H}">
    ${VOICE ? `<audio id="vo" class="clip" data-start="0" data-duration="${DUR}" data-track-index="5" src="voice.wav"></audio>` : ""}
    <div id="stage" class="clip" data-start="0" data-duration="${DUR}" data-track-index="0" data-layout-allow-overflow data-layout-allow-overlap data-layout-allow-occlusion>
      <div id="cam" style="position:absolute; inset:0;">
${body}
      </div>
      <div id="grain"></div>
      <div id="vig"></div>
    </div>
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    const tl = gsap.timeline({ paused: true });
    ${HELPERS}
    boil(${DUR});
    ${J.join("\n    ")}
    window.__timelines["main"] = tl;
  </script>
</body>
</html>`;
writeFileSync(new URL("./index.html", import.meta.url), html);
SFX.sort((a, b) => a[0] - b[0]);
writeFileSync(new URL("./sfx.json", import.meta.url), JSON.stringify(SFX));
const ts = [...new Set(ENT.map((t) => +t.toFixed(3)))].sort((a, b) => a - b);
let worst = 0, wt = 0; for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] > worst) { worst = ts[i] - ts[i - 1]; wt = ts[i - 1]; }
console.log("ok", "DUR", DUR, "entrances", ts.length, "sfx", SFX.length, "largest gap", worst.toFixed(2), "at", wt, "fillers", Object.entries(FILL).map(([k, F]) => `${k}:${F.used}/${F.spots.length}`).join(" "));
