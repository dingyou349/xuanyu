import { useMemo, useState, type CSSProperties, type ReactElement } from "react";
import * as CFC from "../../platform/zeri/conditionFieldCheck.js";
import { TextInput } from "../../components/shared";
import {
  ZeriChip,
  ZeriSelect,
  ZeriToggle,
} from "./zeriUi";
import {
  appendChild,
  childJoiner,
  compileUiTree,
  getAt,
  isUiGroup,
  mapAt,
  removeAt,
  type ZeriConditionRegistry,
  type ZeriConditionTypeSpec,
  type ZeriJoiner,
  type ZeriUiLeaf,
  type ZeriUiNode,
} from "./zeriRegistries";
import { zeriErrorMessage, type ZeriSelectOption } from "./zeriTypes";

const LOGIC_TYPE_LABELS: Readonly<Record<string, string>> = {
  all: "且",
  any: "或",
  xor: "异或",
  not: "非",
  and: "且",
  or: "或",
  group: "分组",
};

export function conditionNodeTypeLabel(registry: ZeriConditionRegistry, typeKey: string): string {
  const specLabel = registry.types[typeKey]?.label;
  if (specLabel) return specLabel;
  const joinerLabel = registry.joiners[typeKey as ZeriJoiner];
  if (joinerLabel) return joinerLabel;
  return LOGIC_TYPE_LABELS[typeKey] || "自定义条件";
}

/**
 * 条件构造树（移动端等价物；原版 components/zeri/ConditionBuilderModal.js）。
 *
 * 逐字继承原版语义：
 *   · 链式模型——组节点不持 op，兄弟第 2 个起各带 joiner（且/或/异或），首行无门；
 *   · 取反=该行 NOT 开关（编译为 not 包裹）；分组支持嵌套；
 *   · 元数据驱动参数表单（fields.kind 渲染；showIf 条件显隐；resetsByValue 形态切换重置）；
 *   · 数字框清空红框 + 行内提示（emptyNumberFieldError 同一判据，与工作台 draftError 同源）；
 *   · validate 不通过即显示原版错误文案，编译预览如实报错。
 * 移动端加性：每行「启用/停用」开关（enabled=false 编译前剔除，见 compileUiTree）。
 */
export interface ConditionBuilderProps {
  registry: ZeriConditionRegistry;
  tree: ZeriUiNode;
  onChange: (tree: ZeriUiNode) => void;
  compact?: boolean;
}

export function ConditionBuilder({ registry, tree, onChange, compact = false }: ConditionBuilderProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [addType, setAddType] = useState<string>(() => Object.keys(registry.types)[0] || "");
  const [expanded, setExpanded] = useState<string>("");
  const outcome = useMemo(() => compileUiTree(registry, tree), [registry, tree]);
  const selectedNode = selected.length ? getAt(tree, selected) : null;

  const typeOptions = Object.entries(registry.types).map(([key, spec]) => ({ value: key, label: `${spec.label || key}` }));
  const joinerOptions = [
    { value: "all", label: registry.joiners.all || "且" },
    { value: "any", label: registry.joiners.any || "或" },
    { value: "xor", label: registry.joiners.xor || "异或" },
  ];

  const setNode = (path: number[], fn: (node: ZeriUiNode) => ZeriUiNode) => onChange(mapAt(tree, path, fn));
  const dropNode = (path: number[]) => {
    onChange(removeAt(tree, path));
    setSelected([]);
  };

  const doAddLeaf = () => {
    const target = selectedNode && isUiGroup(selectedNode) ? selected : [];
    onChange(appendChild(tree, target, registry.newLeaf(addType)));
  };
  const doAddGroup = () => {
    const target = selectedNode && isUiGroup(selectedNode) ? selected : [];
    onChange(appendChild(tree, target, registry.newGroup("all")));
  };

  const renderRow = (node: ZeriUiNode, path: number[], index: number, depth: number) => {
    const key = path.join(".");
    const isSel = key === selected.join(".");
    const group = isUiGroup(node);
    const typeLabel = group ? "分组" : conditionNodeTypeLabel(registry, node.type);
    const label = group
      ? `分组(${node.children.length})`
      : (() => {
          try {
            return registry.summary(node as ZeriUiLeaf) || typeLabel;
          } catch {
            return typeLabel;
          }
        })();
    const cardClass = [
      "zeri-cb-card",
      isSel ? "is-selected" : "",
      node.negate ? "is-negated" : "",
    ].filter(Boolean).join(" ");
    const labelClass = [
      "zeri-cb-label",
      group ? "is-group" : "",
      node.negate ? "is-negated" : "",
    ].filter(Boolean).join(" ");

    return (
      <div
        key={key}
        className="zeri-cb-node"
        data-depth={depth}
        style={{ "--zeri-cb-depth": depth } as CSSProperties}
      >
        <div className={cardClass}>
          {index > 0 ? (
            <ZeriSelect
              label={`${label}的条件连接方式`}
              value={childJoiner(node)}
              options={joinerOptions}
              width={74}
              onChange={(v) => setNode(path, (n) => ({ ...n, joiner: v as ZeriJoiner }))}
            />
          ) : (
            <span className="zeri-cb-lead">{group ? "分组" : "首条"}</span>
          )}
          <button
            type="button"
            className="zeri-cb-select-btn"
            aria-pressed={isSel}
            aria-label={`选择${label}`}
            onClick={() => setSelected(path)}
          >
            <span className={labelClass}>
              {node.negate ? "非 " : ""}
              {label}
              {node.enabled === false ? <span className="zeri-cb-disabled-tag">（停用）</span> : null}
            </span>
            {!group && !compact ? (
              <span className="zeri-cb-type-badge" data-testid="condition-type-badge">
                {typeLabel}
              </span>
            ) : null}
          </button>
        </div>
        <div className="zeri-cb-actions">
          <ZeriToggle checked={node.enabled !== false} label="启用" onChange={(next) => setNode(path, (n) => ({ ...n, enabled: next }))} />
          <ZeriChip text={node.negate ? "取消取反" : "取反"} active={!!node.negate} onClick={() => setNode(path, (n) => ({ ...n, negate: !n.negate }))} />
          {!group ? (
            <ZeriChip text={expanded === key ? "收起参数" : "参数…"} onClick={() => setExpanded(expanded === key ? "" : key)} />
          ) : (
            <>
              <ZeriChip text="+ 条件" onClick={() => onChange(appendChild(tree, path, registry.newLeaf(addType)))} />
              <ZeriChip text="+ 分组" onClick={() => onChange(appendChild(tree, path, registry.newGroup("all")))} />
            </>
          )}
          {path.length ? <ZeriChip text="删除" onClick={() => dropNode(path)} /> : null}
        </div>
        {!group && expanded === key ? (
          <LeafParamsForm
            spec={registry.types[node.type]}
            typeLabel={typeLabel}
            params={(node as ZeriUiLeaf).params || {}}
            onChange={(params) => setNode(path, (n) => ({ ...n, params }))}
          />
        ) : null}
        {group
          ? node.children.map((child, i) => renderRow(child, [...path, i], i, depth + 1))
          : null}
      </div>
    );
  };

  return (
    <div className="zeri-cb-root">
      <div className="zeri-cb-toolbar">
        <ZeriSelect label="征象类型" value={addType} options={typeOptions} width={168} onChange={(v) => setAddType(String(v))} />
        <ZeriChip text="+ 添加条件" onClick={doAddLeaf} />
        <ZeriChip text="+ 添加分组" onClick={doAddGroup} />
        <span className="zeri-inline-label">
          启用 {outcome.enabledLeaves} 条{outcome.disabledLeaves ? ` · 停用 ${outcome.disabledLeaves} 条` : ""}
        </span>
      </div>
      <div>{renderRow(tree, [], 0, 0)}</div>
      <div className={`zeri-cb-status ${outcome.ok ? "is-ok" : "is-error"}`}>
        {outcome.ok ? `${outcome.enabledLeaves} 条条件可搜索` : `条件有误：${outcome.error}`}
      </div>
    </div>
  );
}

// ─────────────────────── 参数表单（原版 ConditionParamsForm 的移动端等价物） ───────────────────────
function LeafParamsForm({ spec, typeLabel, params, onChange }: {
  spec?: ZeriConditionTypeSpec;
  typeLabel: string;
  params: Record<string, unknown>;
  onChange: (params: Record<string, unknown>) => void;
}) {
  if (!spec) {
    return <div className="zeri-cb-missing">条件「{typeLabel}」当前不受支持，请重新选择条件类型。</div>;
  }
  const patch = (key: string, value: unknown) => {
    const fld = (spec.fields || []).find((x) => x && x.key === key && x.resetsByValue);
    const extra = (fld && fld.resetsByValue && fld.resetsByValue[value as string]) || null;
    onChange({ ...params, [key]: value, ...(extra || {}) });
  };
  const numberError = CFC.emptyNumberFieldError(spec, params);
  let validateError = "";
  try {
    validateError = spec.validate ? spec.validate(params) || "" : "";
  } catch (error: unknown) {
    validateError = zeriErrorMessage(error, String(error));
  }
  return (
    <div className="zeri-cb-params">
      {(spec.fields || []).map((f, idx) => {
        if (typeof f.showIf === "function") {
          try {
            if (!f.showIf(params)) return null;
          } catch {
            return null;
          }
        }
        const value = params[f.key];
        let control: ReactElement | null = null;
        if (f.kind === "toggle") {
          control = <ZeriToggle checked={!!value} label={f.label || f.key} onChange={(v) => patch(f.key, v)} />;
        } else if (f.kind === "number") {
          const empty = value === "" || value === null || value === undefined || !Number.isFinite(Number(value));
          control = (
            <div>
              <TextInput
                size="small"
                type="number"
                className="zeri-cb-num-input"
                aria-label={f.label || f.key}
                value={value === undefined || value === null ? "" : String(value)}
                min={f.min}
                max={f.max}
                step={f.step || 1}
                aria-invalid={empty ? "true" : undefined}
                onChange={(e) => patch(f.key, e.target.value === "" ? "" : Number(e.target.value))}
              />
              {empty ? <span className="zeri-cb-num-error">不能留空（留空按 0/内置默认求值）</span> : null}
            </div>
          );
        } else if (f.kind === "time") {
          control = (
            <TextInput
              size="small"
              type="time"
              aria-label={f.label || f.key}
              value={value === undefined || value === null ? "" : String(value)}
              onChange={(e) => patch(f.key, e.target.value)}
            />
          );
        } else if (f.kind === "multiselect") {
          const arr = Array.isArray(value) ? (value as Array<string | number>) : [];
          const options = Array.isArray(f.options) ? f.options : null;
          if (!options) {
            control = <span className="zeri-inline-label">当前已选：{Array.isArray(value) && value.length ? value.join("、") : "未设"}</span>;
          } else {
            control = (
              <span role="group" aria-label={f.label || f.key} className="zeri-cb-multiselect">
                {options.map((o: ZeriSelectOption) => {
                  const on = arr.some((v) => `${v}` === `${o.value}`);
                  return (
                    <ZeriChip
                      key={`${o.value}`}
                      text={`${on ? "✓" : ""}${o.label}`}
                      active={on}
                      disabled={!!o.disabled && !on}
                      onClick={() => patch(f.key, on ? arr.filter((v) => `${v}` !== `${o.value}`) : [...arr, o.value])}
                    />
                  );
                })}
              </span>
            );
          }
        } else {
          const options = Array.isArray(f.options) ? f.options : null;
          if (!options) {
            control = <span className="zeri-inline-label">保持现值：{value == null || value === "" ? "未设" : String(value)}</span>;
          } else {
            control = <ZeriSelect label={f.label || f.key} value={value} options={options} width={150} onChange={(v) => patch(f.key, v)} />;
          }
        }
        return (
          <div key={`${f.key}_${idx}`} className="zeri-cb-field-row">
            {f.kind !== "toggle" ? (
              <span className="zeri-cb-field-label" title={f.hint || undefined}>
                {f.label || f.key}
              </span>
            ) : null}
            <div className="zeri-cb-field-control">{control}</div>
          </div>
        );
      })}
      {numberError ? <div className="zeri-alert-text">{numberError}</div> : null}
      {validateError ? <div className="zeri-alert-text">「{spec.label || typeLabel}」条件：{validateError}</div> : null}
    </div>
  );
}
