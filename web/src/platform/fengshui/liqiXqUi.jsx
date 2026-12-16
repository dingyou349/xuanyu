/* [vendored-fengshui · 移动端 shim] 原版 components/xq-ui 的组件子集（XQSelect / XQSegmented）。
 * 控件由本项目共享的 shadcn 选择器和单选组承载；同一 API 面支持 options 数组
 * （保留原值类型，如元运为 number）或
 * Option/OptGroup 子节点、onChange 传事件对象（与原版调用点 ev.target.value 契约一致）。
 * 不含任何排盘/断事逻辑。**移动端实现，不是原版逐字副本。**
 */
import React from 'react';
import { FieldSelect as SharedSelect } from '../../components/shared/FieldSelect';
import { RadioSegmentedControl } from '../../components/ui/segmented-control';

function optionLabel(value) {
	if (typeof value === 'string' || typeof value === 'number') return String(value);
	return React.Children.toArray(value).map((child) => React.isValidElement(child) ? optionLabel(child.props.children) : String(child)).join('');
}

export function XQSelect({ value, options, children, onChange, dropdownMatchSelectWidth, style, size, className, ...rest }) {
	const groups = [];
	const ungrouped = [];
	if (!Array.isArray(options)) {
		React.Children.forEach(children, (child) => {
			if (!React.isValidElement(child)) return;
			if (child.type === XQSelect.OptGroup) {
				groups.push({ header: child.props.label, options: React.Children.toArray(child.props.children)
					.filter(React.isValidElement).map((option) => ({ value: option.props.value, label: optionLabel(option.props.children), disabled: option.props.disabled })) });
			} else {
				ungrouped.push({ value: child.props.value, label: optionLabel(child.props.children), disabled: child.props.disabled });
			}
		});
	}
	const opts = Array.isArray(options) ? options.map((option)=>({ ...option, label: optionLabel(option.label) })) : ungrouped;
	const allGroups = groups.length ? [...(ungrouped.length ? [{ header: '', options: ungrouped }] : []), ...groups] : undefined;
	return (
		<div style={style}><SharedSelect value={value == null ? '' : value} options={opts} groups={allGroups} className={className}
			ariaLabel={rest['aria-label']} disabled={rest.disabled} id={rest.id} name={rest.name} title={rest.title}
			onChange={(next)=>onChange && onChange({ target: { value: next } })} /></div>
	);
}
XQSelect.Option = function XQSelectOption() { return null; };
XQSelect.OptGroup = function XQSelectOptGroup() { return null; };

export function XQSegmented({ value, options, onChange, className, style, size, ariaLabel }) {
	return (
		<div style={style}><RadioSegmentedControl value={value} className={className} ariaLabel={ariaLabel} size={size === 'small' ? 'sm' : 'md'}
			options={(options || []).map((option)=>({ ...option, ariaLabel: typeof option.label === 'string' ? option.label : undefined }))}
			onChange={(next)=>onChange && onChange({ target: { value: next } })} /></div>
	);
}
