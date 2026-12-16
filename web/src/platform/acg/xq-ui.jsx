import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox as SharedCheckbox } from "@/components/ui/checkbox";
import { Switch as SharedSwitch } from "@/components/ui/switch";
/* 移动端 shim：ACG 工作台的非计算 UI 适配，不是参考端逐字副本。 */
import React from 'react';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from '../../components/ui/dialog';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { FieldSelect as SharedSelect } from '../../components/shared/FieldSelect';
import { RadioSegmentedControl } from '../../components/ui/segmented-control';
import { AstroMsg, AstroMsgCN } from '../../renderers/astroClassical/astroText.js';
import { AstroFont } from '../../renderers/astroClassical/astroConst.js';
import { AstroLines, AsteroidLines, Angles } from './AcgHelper.js';
import moment from './moment.js';

const style = (...parts) => Object.assign({}, ...parts.filter(Boolean));
const DrawerPortalContext = React.createContext(null);
const optionText = (node) => React.Children.toArray(node).map((child) =>
  React.isValidElement(child) ? optionText(child.props.children) : String(child)).join('');
// The reference selector renders glyph-font characters (e.g. A M 0) instead
// of text. Decode only that known three-glyph pattern for assistive technology.
const lineLabel = (children) => {
  const glyph = React.Children.toArray(children)[0];
  if (!React.isValidElement(glyph) || glyph.props.style?.fontFamily !== AstroFont) return undefined;
  const parts = React.Children.toArray(glyph.props.children).filter((part) => typeof part === 'string' && part.trim());
  if (parts.length !== 3 || parts[1] !== AstroMsg.Asp0) return undefined;
  const body = [...AstroLines, ...AsteroidLines].find((key) => AstroMsg[key] === parts[0]);
  const angle = Angles.find((key) => AstroMsg[key] === parts[2]);
  return body && angle ? `${AstroMsgCN[body]} ${AstroMsgCN[angle]}线` : undefined;
};

export function XQPanel({ children, className = '', style: s, ...rest }) {
  return <div className={`acg-ui-panel ${className}`} style={s} {...rest}>{children}</div>;
}
export function XQToolbar({ children, className, style: s }) {
  return <div className={className} style={style({ display: 'flex', gap: 6, flexWrap: 'wrap' }, s)}>{children}</div>;
}
export function XQSwitch({ checked, onChange, 'aria-label': ariaLabel }) {
  return <SharedSwitch unstyled className="acg-ui-switch" aria-label={ariaLabel} checked={!!checked}
    onCheckedChange={(next) => onChange && onChange(next)} />;
}
export function XQCheckItem({ children, checked, onClick }) {
  const label = lineLabel(children);
  return <SharedCheckbox unstyled nativeButton render={<ShadcnButton unstyled type="button" />} className="acg-ui-check" aria-label={label} title={label} checked={!!checked} onCheckedChange={() => onClick && onClick()}>
    <span aria-hidden="true">{checked ? '✓' : ''}</span>{children}</SharedCheckbox>;
}
export function XQCheckList({ children, columns, style: s }) {
  return <div style={style({ display: 'grid', gridTemplateColumns: 'repeat(' + (columns || 1) + ', minmax(0, 1fr))', gap: 4 }, s)}>{children}</div>;
}
export function XQSegmented({ value, options, onChange, ariaLabel }) {
  const choices = options || [];
  return <RadioSegmentedControl className="acg-ui-segmented" value={value} options={choices}
    ariaLabel={ariaLabel || choices.map((option) => optionText(option.label)).join(' / ')}
    onChange={(next) => onChange && onChange({ target: { value: next } })} />;
}
export function XQSelect({ value, onChange, children, size, style: s, dropdownMatchSelectWidth, 'aria-label': ariaLabel }) {
  const portalContainer = React.useContext(DrawerPortalContext);
  const options = React.Children.toArray(children).filter(React.isValidElement).map((child) => ({
    value: child.props.value, label: optionText(child.props.children), disabled: child.props.disabled,
  }));
  return <span className="acg-ui-select-wrap" style={s}>
    <SharedSelect ariaLabel={ariaLabel} value={value == null ? '' : value} onChange={onChange}
      options={options} selectClassName="acg-ui-select [.horosa-acg-page_.acg-row:first-child_&]:w-auto" portalContainer={portalContainer || undefined} />
  </span>;
}
XQSelect.Option = function XQSelectOption() { return null; };
export function XQDatePicker({ value, onChange, placeholder, allowClear, style: s }) {
  return <ShadcnInput unstyled className="acg-ui-date" type="date" value={value && typeof value.format === 'function' ? value.format('YYYY-MM-DD') : ''}
    aria-label={placeholder} placeholder={placeholder} style={s} onChange={(e) => {
      const next = e.target.value ? moment(e.target.value) : null;
      if (onChange) onChange(next && next.isValid() ? next : null);
    }} />;
}
export function XQDrawer({ open, onClose, children, title, width, placement, maskClosable, className = '' }) {
  useBodyScrollLock(Boolean(open));
  const [portalNode, setPortalNode] = React.useState(null);
  if (!open) return null;
  return <Dialog open disablePointerDismissal={!maskClosable} onOpenChange={(nextOpen) => { if (!nextOpen) onClose?.(); }}>
    <DialogPortal>
      <div className="acg-ui-drawer-backdrop">
        <DialogOverlay unstyled contained className="acg-ui-drawer-backdrop-layer" />
        <DialogPopup ref={setPortalNode} className={`acg-ui-drawer acg-ui-drawer--${placement || 'right'} ${className}`} data-glassy-float aria-label={title}
          style={{ width: `min(${width || 420}px, 100vw)` }}>
          <DrawerPortalContext.Provider value={portalNode}>
            <header><ShadcnButton unstyled type="button" aria-label="关闭" onClick={onClose}>×</ShadcnButton><strong>{title}</strong></header>
            <div className="acg-ui-drawer-body">{children}</div>
          </DrawerPortalContext.Provider>
        </DialogPopup>
      </div>
    </DialogPortal>
  </Dialog>;
}
