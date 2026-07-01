interface Point {
  week: number;
  weightKg: number;
  date: string;
}

// 轻量 SVG 折线图,展示每周体重预测曲线
export default function ProjectionChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return <p className="text-sm text-foreground/50">Not enough data to chart.</p>;
  }

  const W = 320;
  const H = 160;
  const pad = 28;
  const weights = points.map((p) => p.weightKg);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const range = maxW - minW || 1;
  const maxWeek = points[points.length - 1].week || 1;

  const xy = (p: Point) => {
    const x = pad + (p.week / maxWeek) * (W - pad * 2);
    const y = pad + (1 - (p.weightKg - minW) / range) * (H - pad * 2);
    return { x, y };
  };

  const path = points
    .map((p, i) => {
      const { x, y } = xy(p);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const first = xy(points[0]);
  const last = xy(points[points.length - 1]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Weight projection">
      <defs>
        <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.25" />
          <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L${last.x},${H - pad} L${first.x},${H - pad} Z`} fill="url(#grad)" />
      <path d={path} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={first.x} cy={first.y} r="4" fill="var(--brand)" />
      <circle cx={last.x} cy={last.y} r="5" fill="var(--brand-dark)" />
      <text x={first.x} y={first.y - 8} fontSize="10" fill="currentColor" textAnchor="middle">
        {points[0].weightKg}kg
      </text>
      <text x={last.x} y={last.y - 8} fontSize="10" fill="currentColor" textAnchor="end">
        {points[points.length - 1].weightKg}kg
      </text>
    </svg>
  );
}
