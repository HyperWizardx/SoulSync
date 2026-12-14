// Ánimo y estrés (1–5) de los últimos días en SVG propio: la Brújula ya no carga Recharts (~137 KB gzip).
const W = 100;
const H = 40;
const y = (v: number) => H - ((v - 1) / 4) * H;

/** Curva suave sin pasarse de los valores: tangentes horizontales en cada punto (como monotoneX). */
function smoothPath(values: number[]) {
  const step = W / (values.length - 1);
  return values
    .map((v, i) => {
      if (i === 0) return `M0,${y(v)}`;
      const mx = (i - 0.5) * step;
      return `C${mx},${y(values[i - 1])} ${mx},${y(v)} ${i * step},${y(v)}`;
    })
    .join("");
}

const shortDate = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;

export function MoodStressTrend({ data }: { data: { date: string; mood: number; stress: number }[] }) {
  const last = data[data.length - 1];
  const stroke = { fill: "none", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" } as const;
  return (
    <figure className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 gap-1.5">
        <div className="flex flex-col justify-between text-[11px] leading-none text-muted-foreground" aria-hidden="true">
          <span>5</span>
          <span>1</span>
        </div>
        {/* El SVG va absoluto: así llena la caja sin imponer su proporción 100:40. */}
        <div className="relative min-w-0 flex-1">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible animate-chart-reveal"
            role="img"
            aria-label={`Ánimo y estrés de tus últimos ${data.length} registros. El más reciente: ánimo ${last.mood} de 5 y estrés ${last.stress} de 5.`}
          >
            {[1, 2, 3, 4, 5].map((v) => (
              <line key={v} x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={smoothPath(data.map((d) => d.mood))} stroke="var(--soul-teal)" {...stroke} />
            <path d={smoothPath(data.map((d) => d.stress))} stroke="var(--destructive)" {...stroke} />
          </svg>
        </div>
      </div>
      <figcaption className="mt-1.5 flex items-center justify-between pl-4 text-[11px] text-muted-foreground">
        <span>{shortDate(data[0].date)}</span>
        <span className="flex gap-3">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-soul-teal" aria-hidden="true" />Ánimo</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-destructive" aria-hidden="true" />Estrés</span>
        </span>
        <span>{shortDate(last.date)}</span>
      </figcaption>
    </figure>
  );
}
