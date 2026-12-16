export interface DirectionTelemetryItem {
  label: string;
  value: string | number | null | undefined;
  emphasis?: boolean;
  title?: string;
}

interface Props {
  items: DirectionTelemetryItem[];
  ariaLabel?: string;
  className?: string;
}

export function DirectionTelemetryStrip({ items, ariaLabel = '推运关键参数', className = '' }: Props) {
  const validItems = items.filter((item) => {
    if (item.value === null || item.value === undefined) return false;
    return String(item.value).trim() !== '';
  });
  if (validItems.length === 0) return null;

  return (
    <dl className={`direction-telemetry-strip ${className}`.trim()} aria-label={ariaLabel}>
      {validItems.map((item) => (
        <div
          key={item.label}
          className={`direction-telemetry-item${item.emphasis ? ' is-emphasis' : ''}`}
          title={item.title}
        >
          <dt>{item.label}</dt>
          <dd className="xy-telemetry-num">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
