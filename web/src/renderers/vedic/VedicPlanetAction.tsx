import { Tooltip } from '@base-ui/react/tooltip';
import { useId } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Button } from '../../components/ui/button';

interface Props {
  planetId: string;
  label: string;
  selected: boolean;
  onPlanetClick?: (planetId: string) => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

/** A chart point is actionable only when its owner provides the aspect callback. */
export function VedicPlanetAction({ planetId, label, selected, onPlanetClick, className, style, children }: Props) {
  const tooltipId = useId();
  if (!onPlanetClick) return <span className={className} style={style} title={label}>{children}</span>;

  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        delay={240}
        render={(triggerProps, state) => (
          <Button {...triggerProps} unstyled type="button" aria-describedby={state.open ? tooltipId : undefined} />
        )}
        className={['horosa-india-planet-action', className].filter(Boolean).join(' ')}
        style={style}
        aria-label={`${label}，相映照见`}
        aria-pressed={selected}
        onClick={event => { event.stopPropagation(); onPlanetClick(planetId); }}
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Positioner className="horosa-india-planet-tooltip-positioner" sideOffset={6} collisionPadding={8}>
          <Tooltip.Popup id={tooltipId} role="tooltip" className="horosa-india-planet-tooltip">
            <strong>{label}</strong>
            <span>{selected ? '再次点击取消高亮' : '点击查看相映照见'}</span>
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
