import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider as ShadcnSlider } from "@/components/ui/slider";
/* [vendored-acg · 移动端 shim] 原版依赖的 antd 组件子集（Row/Col/Input/Slider/Spin/Empty）。
 * 星阙移动端未随包 antd；这些组件在原版里只做布局/受控输入，此处以最简等价 DOM 落地，
 * **不含任何排盘逻辑，也不是原版逐字副本。**
 */
import React from 'react';

export function Row({ children, align, style, ...rest }) { return <div className="acg-row" style={{ display: 'flex', flexWrap: 'wrap', alignItems: align === 'middle' ? 'center' : undefined, ...style }} {...rest}>{children}</div>; }
export function Col({ children, span, style, ...rest }) { return <div className="acg-col" style={{ ...(span ? { '--acg-col-w': `${span / 24 * 100}%` } : null), minWidth: 0, ...style }} {...rest}>{children}</div>; }
export function Input({ value, onChange, onBlur, placeholder, size, style, title }) {
	return <ShadcnInput unstyled value={value === undefined || value === null ? '' : value} onChange={onChange} onBlur={onBlur}
		placeholder={placeholder} style={style} title={title} />;
}
export function Slider({ min, max, step, value, onChange, onAfterChange, style, 'aria-label': ariaLabel }) {
	return <ShadcnSlider className="acg-ui-slider" min={min} max={max} step={step} value={value} thumbLabel={ariaLabel}
		onValueChange={(next) => onChange?.(next)} onValueCommitted={(next) => onAfterChange?.(next)} style={style} />;
}
export function Spin() { return <span className="acg-spin">…</span>; }
export function Empty({ description }) { return <div className="acg-empty">{description || '暂无数据'}</div>; }
