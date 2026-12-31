// Konfetti beim Abhaken. Liegt direkt im <body>, damit es weiterfliegt, wenn sich die Seite neu aufbaut.
const COLORS = ["#ff5d73", "#ffb020", "#ffd93d", "#36c98d", "#3da5ff", "#9b6bff"];

/** `from`: die abgehakte Karte. `big`: Regen über den ganzen Bildschirm (alles für heute erledigt). */
export function throwConfetti(from: DOMRect | null, big = false) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = document.createElement("div");
  box.className = "burst";
  box.setAttribute("aria-hidden", "true");
  box.dataset.size = big ? "big" : "small";
  document.body.append(box);
  const w = window.innerWidth, h = window.innerHeight, rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const piece = (x: number, y: number, frames: Keyframe[], ms: number, delay = 0) => {
    const i = document.createElement("i");
    Object.assign(i.style, { left: `${x}px`, top: `${y}px`, background: COLORS[Math.floor(Math.random() * COLORS.length)] });
    box.append(i);
    i.animate(frames, { duration: ms, delay, easing: "cubic-bezier(.2,.6,.4,1)", fill: "both" });
  };
  const move = (x: number, y: number, turn: number, opacity = 1) => ({ transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`, opacity });
  if (big) {
    for (let n = 0; n < 140; n++) {
      const drift = rnd(-80, 80), turn = rnd(-720, 720);
      piece(rnd(0, w), -20, [move(0, 0, 0), move(drift, h * 0.8, turn * 0.8), move(drift * 1.3, h + 40, turn, 0)], rnd(1800, 2800), rnd(0, 700));
    }
  } else {
    // Wurf von der Karte aus: erst nach oben auseinander, dann fallen
    const x = from ? from.right - 36 : w / 2, y = from ? from.top + from.height / 2 : h / 2;
    for (let n = 0; n < 36; n++) {
      const dx = rnd(-170, 110), up = rnd(-190, -40), turn = rnd(-540, 540);
      piece(x, y, [move(0, 0, 0), move(dx * 0.7, up, turn * 0.5), move(dx, up + rnd(160, 300), turn, 0)], rnd(1100, 1600));
    }
  }
  setTimeout(() => box.remove(), big ? 3700 : 1800);
}
