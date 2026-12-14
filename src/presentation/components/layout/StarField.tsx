// Fondo de estrellas titilantes. Posiciones con un pseudoazar entero fijo: el servidor y el
// navegador dibujan lo mismo (sin aviso de hidratación) y no hace falta un efecto.
interface Star { id: number; left: string; top: string; size: number; delay: string }

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = seeded(2026);
const STARS: Star[] = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  left: `${(rand() * 100).toFixed(2)}%`,
  top: `${(rand() * 100).toFixed(2)}%`,
  size: Math.round((rand() * 2 + 1) * 100) / 100,
  delay: `${(rand() * 5).toFixed(2)}s`,
}));

export function StarField() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {STARS.map((star) => (
        <div
          key={star.id}
          className="absolute rounded-full bg-foreground animate-star-twinkle"
          style={{ left: star.left, top: star.top, width: star.size, height: star.size, animationDelay: star.delay }}
        />
      ))}
    </div>
  );
}
