// Die drei großen Effekte, auf eine Zeichenfläche über der ganzen Seite gemalt (wie das Konfetti direkt im <body>).
export type Show = { kind: "silvester"; seconds: number } | { kind: "geburtstag"; text: string } | { kind: "schatz"; text: string };

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 1 - Math.pow(1 - clamp(v), 3);
const back = (v: number) => { const x = clamp(v) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type G = CanvasRenderingContext2D;
type Painter = (g: G, t: number, w: number, h: number) => void;

const glow = (g: G, x: number, y: number, r: number, col: string, a: number) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r);
};
/** Zentrierte Zeile, die auch auf dem Handy in die Breite passt. */
const line = (g: G, text: string, x: number, y: number, size: number, max: number, weight = 800) => {
  g.textAlign = "center";
  g.font = `${weight} ${size}px Nunito, system-ui, sans-serif`;
  const wide = g.measureText(text).width;
  if (wide > max) g.font = `${weight} ${(size * max) / wide}px Nunito, system-ui, sans-serif`;
  g.fillText(text, x, y);
};

// ---------- Silvester ----------
const SKY = ["255,196,92", "126,214,255", "255,140,190", "170,255,190", "255,214,120"];
function fireworks(seconds: number): Painter {
  // alle anderthalb Sekunden eine Rakete, ruhig nacheinander
  const rockets = Array.from({ length: Math.max(3, Math.floor((seconds - 3) / 1.4)) }, (_, i) => ({
    t0: 0.2 + i * 1.4 + rnd(-0.2, 0.2), x: rnd(0.15, 0.85), y: rnd(0.18, 0.4), col: SKY[i % SKY.length],
    p: Array.from({ length: 110 }, () => { const a = rnd(0, 6.283), v = Math.sqrt(rnd(0.05, 1)); return { vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(1.6, 2.7), tw: rnd(0, 6) }; }),
  }));
  const stars = Array.from({ length: 70 }, () => [rnd(0, 1), rnd(0, 0.55), rnd(0.6, 1.7), rnd(0, 6)]);
  return (g, t, w, h) => {
    const u = Math.max(0.55, Math.min(1.4, Math.min(w / 900, h / 700)));
    g.fillStyle = `rgba(8,12,36,${0.84 * ease(t / 0.8)})`; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "lighter";
    for (const [x, y, r, ph] of stars) { g.fillStyle = `rgba(255,255,255,${(0.25 + 0.2 * Math.sin(t * 1.3 + ph)) * ease(t)})`; g.beginPath(); g.arc(x * w, y * h, r, 0, 7); g.fill(); }
    for (const r of rockets) {
      const rx = r.x * w, ry = r.y * h, up = (t - r.t0) / 0.9;
      if (up > 0 && up < 1) for (let i = 0; i < 14; i++) {
        const v = ease(up - i * 0.018);
        g.fillStyle = `rgba(255,220,170,${0.7 * (1 - i / 14) * (1 - up * 0.5)})`;
        g.beginPath(); g.arc(rx + Math.sin(v * 7) * 3, h + 20 - (h + 20 - ry) * v, 2.4 - i * 0.13, 0, 7); g.fill();
      }
      const a = t - r.t0 - 0.9;
      if (a < 0 || a > 2.8) continue;
      glow(g, rx, ry, 320 * u, r.col, 0.28 * Math.max(0, 1 - a / 1.1));
      const pos = (p: { vx: number; vy: number }, at: number) => { const k = (1 - Math.exp(-1.7 * at)) / 1.7; return [rx + p.vx * 190 * u * k, ry + (p.vy * 190 * k + 24 * at * at) * u]; };
      for (const p of r.p) {
        const f = 1 - a / p.life;
        if (f <= 0) continue;
        const tw = a > 1.1 ? 0.75 + 0.25 * Math.sin(a * 9 + p.tw) : 1;
        const [x1, y1] = pos(p, a), [x0, y0] = pos(p, Math.max(0, a - 0.22));
        const s = g.createLinearGradient(x0, y0, x1 + 0.01, y1);
        s.addColorStop(0, `rgba(${r.col},0)`); s.addColorStop(1, `rgba(${r.col},${f * tw})`);
        g.strokeStyle = s; g.lineWidth = 2.2; g.lineCap = "round"; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        glow(g, x1, y1, 7, r.col, 0.5 * f * tw);
      }
    }
    g.globalCompositeOperation = "source-over";
    const a = ease((t - 2.4) / 1.6);
    g.fillStyle = `rgba(255,246,225,${a})`; g.shadowColor = "rgba(255,200,110,.7)"; g.shadowBlur = 24;
    line(g, "Frohes neues Jahr", w / 2, h * 0.78 + 14 * (1 - a), 58 * u, w - 32);
    g.shadowBlur = 0;
  };
}

// ---------- Geburtstag ----------
const BALLOONS: [number, number, string, string, number][] = [[0.06, 0, "#ff7aa2", "#c93d6e", 44], [0.13, 0.5, "#6fc3ff", "#2b7fc4", 38], [0.93, 0.3, "#ffd25e", "#cf9312", 46], [0.86, 0.9, "#8fe0b4", "#35996b", 36], [0.95, 1.3, "#b79bff", "#6f4fc7", 32]];
function balloon(g: G, x: number, y: number, r: number, light: string, dark: string, sway: number) {
  g.save(); g.translate(x, y); g.rotate(sway * 0.06);
  g.strokeStyle = "rgba(90,96,120,.55)"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, r * 1.28);
  g.bezierCurveTo(-12 - sway * 8, r * 1.9, 12 - sway * 14, r * 2.5, -sway * 18, r * 3.4); g.stroke();
  const q = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.35);
  q.addColorStop(0, "#fff"); q.addColorStop(0.18, light); q.addColorStop(1, dark);
  g.fillStyle = q; g.globalAlpha = 0.93; g.shadowColor = "rgba(30,35,70,.22)"; g.shadowBlur = 16; g.shadowOffsetY = 8;
  g.beginPath(); g.moveTo(0, r * 1.2);
  g.bezierCurveTo(-r * 0.55, r * 0.95, -r, r * 0.4, -r, -r * 0.12); g.bezierCurveTo(-r, -r * 0.75, -r * 0.55, -r * 1.15, 0, -r * 1.15);
  g.bezierCurveTo(r * 0.55, -r * 1.15, r, -r * 0.75, r, -r * 0.12); g.bezierCurveTo(r, r * 0.4, r * 0.55, r * 0.95, 0, r * 1.2); g.fill();
  g.shadowColor = "transparent"; g.fillStyle = dark; g.beginPath(); g.moveTo(0, r * 1.17); g.lineTo(-6, r * 1.32); g.lineTo(6, r * 1.32); g.fill();
  g.restore();
}
const balloons = (text: string): Painter => (g, t, w, h) => {
  const u = Math.max(0.65, Math.min(1.2, w / 1100));
  BALLOONS.forEach(([x, d, light, dark, r], i) => {
    const a = t - d * 0.7;
    if (a >= 0) balloon(g, x * w + Math.sin(t * 0.8 + i) * 12, h + 60 - a * (h + 260) / 5.4 * (1 + i * 0.04), r * u, light, dark, Math.sin(t * 1.1 + i * 2));
  });
  if (t < 1.2) return;
  const s = back((t - 1.2) / 0.9);
  g.save(); g.globalAlpha = 1 - ease((t - 6) / 0.7); g.translate(w / 2, h - Math.max(110, h * 0.12)); g.scale(s, s);
  g.font = "800 28px Nunito, system-ui, sans-serif";
  const wide = Math.min(w - 32, g.measureText(text).width + 64);
  g.shadowColor = "rgba(30,35,70,.25)"; g.shadowBlur = 30; g.shadowOffsetY = 10; g.fillStyle = "#fff";
  g.beginPath(); g.roundRect(-wide / 2, -36, wide, 72, 36); g.fill(); g.shadowColor = "transparent";
  g.fillStyle = "#2c2c4a"; line(g, text, 0, 10, 28, wide - 40);
  g.restore();
};

// ---------- Schatz ----------
function wood(g: G, x: number, y: number, w: number, h: number) {
  const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, "#b4683a"); q.addColorStop(1, "#6e3818");
  g.fillStyle = q; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill();
  g.strokeStyle = "rgba(60,25,8,.35)"; g.lineWidth = 2;
  for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + 4, y + (k * h) / 4); g.lineTo(x + w - 4, y + (k * h) / 4); g.stroke(); }
}
function gold(g: G, x: number, y: number, w: number, h: number, r = 4) {
  const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, "#fff0a8"); q.addColorStop(0.45, "#f0b429"); q.addColorStop(1, "#a9700b");
  g.fillStyle = q; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
}
function coin(g: G, x: number, y: number, r: number, spin: number) {
  g.save(); g.translate(x, y); g.scale(Math.max(0.15, Math.abs(Math.cos(spin))), 1);
  const q = g.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r); q.addColorStop(0, "#fff6c2"); q.addColorStop(0.6, "#f5bd31"); q.addColorStop(1, "#b97f0d");
  g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
  g.strokeStyle = "#c98f14"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * 0.68, 0, 7); g.stroke();
  g.restore();
}
function chest(text: string): Painter {
  const coins = Array.from({ length: 22 }, (_, i) => ({ vx: rnd(-270, 270), vy: rnd(-520, -300), d: 1.35 + i * 0.05, ph: rnd(0, 6), r: rnd(11, 17), floor: rnd(42, 68) }));
  return (g, t, w, h) => {
    const u = Math.min(1.2, w / 600, h / 700);
    g.fillStyle = `rgba(20,24,56,${0.76 * ease(t / 0.5)})`; g.fillRect(0, 0, w, h);
    const s = back(t / 0.7), open = back((t - 1) / 0.8), shake = t > 0.7 && t < 1.05 ? Math.sin(t * 55) * 0.025 : 0;
    // Ursprung: Mitte der Truhe
    g.save(); g.translate(w / 2, h * 0.55); g.scale(u, u);
    g.save(); g.scale(s, s); g.rotate(shake);
    if (open > 0) {
      g.globalCompositeOperation = "lighter"; glow(g, 0, -70, 340, "255,205,90", 0.55 * clamp(open));
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (i - 4) * 0.22 + Math.sin(t * 0.6) * 0.04;
        const q = g.createRadialGradient(0, -60, 40, 0, -60, 340); q.addColorStop(0, `rgba(255,220,130,${0.16 * clamp(open)})`); q.addColorStop(1, "rgba(255,220,130,0)");
        g.fillStyle = q; g.beginPath(); g.moveTo(0, -60);
        g.lineTo(Math.cos(a - 0.05) * 420, -60 + Math.sin(a - 0.05) * 420); g.lineTo(Math.cos(a + 0.05) * 420, -60 + Math.sin(a + 0.05) * 420); g.fill();
      }
      g.globalCompositeOperation = "source-over";
    }
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(0, 72, 160, 16, 0, 0, 7); g.fill();
    // Deckel klappt nach hinten auf
    const lid = 1 - 1.75 * clamp(open);
    g.save(); g.translate(0, -48); g.scale(1, lid); wood(g, -132, -66, 264, 68);
    if (lid > 0) { gold(g, -92, -66, 18, 68); gold(g, 74, -66, 18, 68); } else { g.fillStyle = "rgba(40,14,4,.5)"; g.fillRect(-120, -56, 240, 50); }
    gold(g, -132, -8, 264, 12); g.restore();
    if (open > 0.2) {
      g.fillStyle = "#3a1806"; g.beginPath(); g.ellipse(0, -46, 124, 20, 0, 0, 7); g.fill();
      for (let i = 0; i < 13; i++) coin(g, -96 + i * 16, -47 - (i % 3) * 6, 15, 0.3 + i);
    }
    wood(g, -132, -46, 264, 114); gold(g, -132, -48, 264, 13); gold(g, -92, -46, 18, 114); gold(g, 74, -46, 18, 114); gold(g, -132, 56, 264, 12);
    gold(g, -24, -38, 48, 54, 9); g.fillStyle = "#5a3305"; g.beginPath(); g.arc(0, -18, 7, 0, 7); g.fill(); g.fillRect(-3, -18, 6, 20);
    g.restore();
    for (const k of coins) {
      const a = t - k.d;
      if (a < 0) continue;
      let y = -60 + k.vy * a + 520 * a * a;
      const land = y > k.floor + 40 && k.vy + 1040 * a > 0;
      if (land) y = k.floor + 40;
      coin(g, k.vx * Math.min(a, 1.25), y, k.r, land ? 0.4 + k.ph * 0.1 : k.ph + a * 7);
    }
    g.restore();
    const a = ease((t - 2) / 0.8), y = h * 0.55 + 170 * u;
    g.fillStyle = `rgba(255,255,255,${a})`; line(g, text, w / 2, y + 12 * (1 - a), 46 * u, w - 32);
    g.fillStyle = `rgba(255,255,255,${a * 0.8})`; line(g, "Antippen zum Schließen", w / 2, y + 44 * u, Math.max(15, 22 * u), w - 32, 600);
  };
}

let queue: Promise<void> = Promise.resolve();
const running = new Set<string>();

/**
 * Spielt einen Effekt ab; mehrere kommen nacheinander. Ballons lassen die Seite bedienbar,
 * Feuerwerk und Truhe liegen darüber und enden beim Antippen. Bei „Bewegung reduzieren“ steht das Bild still.
 */
export function play(show: Show): void {
  const key = show.kind + ("text" in show ? show.text : "");
  if (running.has(key)) return; // nicht doppelt anstellen
  running.add(key);
  queue = queue.then(() => new Promise<void>((done) => {
    const canvas = document.createElement("canvas");
    canvas.className = "fxshow";
    canvas.dataset.kind = show.kind;
    const blocking = show.kind !== "geburtstag";
    canvas.style.pointerEvents = blocking ? "auto" : "none";
    if (show.kind === "silvester") canvas.setAttribute("aria-label", "Frohes neues Jahr"); else canvas.setAttribute("aria-label", show.text);
    document.body.append(canvas);
    const g = canvas.getContext("2d")!;
    const seconds = show.kind === "silvester" ? show.seconds : show.kind === "geburtstag" ? 6.8 : 9;
    const paint = show.kind === "silvester" ? fireworks(seconds) : show.kind === "geburtstag" ? balloons(show.text) : chest(show.text);
    const calm = still();
    const start = performance.now();
    let frame = 0;
    const end = () => { cancelAnimationFrame(frame); clearTimeout(calmEnd); canvas.remove(); running.delete(key); done(); };
    const draw = (now: number) => {
      const t = calm ? 3.6 : (now - start) / 1000;
      const ratio = window.devicePixelRatio > 1.5 ? 1.5 : window.devicePixelRatio; // am Raspberry Pi nicht mehr Pixel als nötig
      const w = window.innerWidth, h = window.innerHeight;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
      paint(g, t, w, h);
      if (calm) return;
      if (t >= seconds) end(); else frame = requestAnimationFrame(draw);
    };
    const calmEnd = calm ? window.setTimeout(end, 5000) : 0;
    frame = requestAnimationFrame(draw);
    // erst nach einem Moment schließbar, damit der auslösende Tipp nicht gleich wieder schließt
    if (blocking) canvas.addEventListener("click", () => { if (performance.now() - start > 600) end(); });
  }));
}
