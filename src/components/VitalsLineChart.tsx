interface ChartPoint {
  value: number;
  label: string;
  detailLabel: string;
}

interface ChartSeries {
  name: string;
  color: string;
  points: ChartPoint[];
}

interface VitalsLineChartProps {
  series: ChartSeries[];
  min?: number;
  max?: number;
  unit: string;
  emptyMessage: string;
}

const WIDTH = 820;
const HEIGHT = 300;
const PAD_LEFT = 48;
const PAD_RIGHT = 24;
const PAD_TOP = 24;
const PAD_BOTTOM = 70;

export default function VitalsLineChart({ series, min, max, unit, emptyMessage }: VitalsLineChartProps) {
  const allValues = series.flatMap(item => item.points.map(point => point.value)).filter(value => Number.isFinite(value));

  if (allValues.length === 0) {
    return (
      <div className="h-72 flex items-center justify-center text-on-surface-variant bg-surface-container-low rounded-2xl">
        {emptyMessage}
      </div>
    );
  }

  const valueMin = min ?? Math.max(0, Math.min(...allValues) - 10);
  const valueMax = max ?? Math.max(...allValues) + 10;
  const range = Math.max(1, valueMax - valueMin);
  const maxPoints = Math.max(...series.map(item => item.points.length));

  const xFor = (index: number) => {
    if (maxPoints <= 1) return PAD_LEFT + (WIDTH - PAD_LEFT - PAD_RIGHT) / 2;
    return PAD_LEFT + (index / (maxPoints - 1)) * (WIDTH - PAD_LEFT - PAD_RIGHT);
  };

  const yFor = (value: number) => PAD_TOP + ((valueMax - value) / range) * (HEIGHT - PAD_TOP - PAD_BOTTOM);

  const ticks = [valueMax, valueMin + range * 0.75, valueMin + range * 0.5, valueMin + range * 0.25, valueMin];
  const labelPoints = series.find(item => item.points.length > 0)?.points || [];
  const labelEvery = Math.max(1, Math.ceil(labelPoints.length / 5));

  return (
    <div className="overflow-x-auto pb-2">
      <svg className="min-w-[760px] w-full h-[320px]" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img">
        {ticks.map((tick, index) => {
          const y = yFor(tick);
          return (
            <g key={index}>
              <line x1={PAD_LEFT} y1={y} x2={WIDTH - PAD_RIGHT} y2={y} stroke="currentColor" className="text-outline/20" strokeDasharray="4 6" />
              <text x={PAD_LEFT - 10} y={y + 4} textAnchor="end" className="fill-current text-[11px] text-on-surface-variant font-semibold">
                {Math.round(tick)}
              </text>
            </g>
          );
        })}

        {series.map((item) => {
          const path = item.points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${xFor(index)} ${yFor(point.value)}`).join(' ');
          return (
            <g key={item.name}>
              <path d={path} fill="none" stroke={item.color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              {item.points.map((point, index) => (
                <g key={`${item.name}-${index}`} className="group">
                  <circle cx={xFor(index)} cy={yFor(point.value)} r="5" fill={item.color} stroke="white" strokeWidth="2">
                    <title>{`${item.name}: ${point.value} ${unit}\n${point.detailLabel}`}</title>
                  </circle>
                  <g className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <rect x={xFor(index) - 58} y={yFor(point.value) - 48} width="116" height="34" rx="10" fill="#181c1e" />
                    <text x={xFor(index)} y={yFor(point.value) - 28} textAnchor="middle" className="fill-white text-[12px] font-bold">
                      {point.value} {unit}
                    </text>
                    <text x={xFor(index)} y={yFor(point.value) - 16} textAnchor="middle" className="fill-white/80 text-[9px]">
                      {point.detailLabel}
                    </text>
                  </g>
                </g>
              ))}
            </g>
          );
        })}

        {labelPoints.map((point, index) => (
          (index % labelEvery === 0 || index === labelPoints.length - 1) && (
            <g key={`label-${index}`}>
              <text x={xFor(index)} y={HEIGHT - 42} textAnchor="middle" className="fill-current text-[11px] text-on-surface-variant font-bold">
                {point.label.split('\n')[0]}
              </text>
              <text x={xFor(index)} y={HEIGHT - 26} textAnchor="middle" className="fill-current text-[10px] text-on-surface-variant">
                {point.label.split('\n')[1] || ''}
              </text>
            </g>
          )
        ))}
      </svg>
    </div>
  );
}
