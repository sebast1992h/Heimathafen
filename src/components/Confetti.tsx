/** Kurzer Konfettiregen; wer Bewegung reduziert hat, sieht nichts davon. */
export function Confetti({ full }: { full?: boolean }) {
  return (
    <span className={`confetti${full ? " full" : ""}`} aria-hidden>
      {Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.12}s`, background: `hsl(${(i * 47) % 360} 80% 60%)` }} />)}
    </span>
  );
}
