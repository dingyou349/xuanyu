import { useMemo, useState, type ReactElement } from "react";
import * as CFC from "../../platform/zeri/conditionFieldCheck.js";
import { XQInput } from "../../components/xq-ui";
import { Button as ShadcnButton } from "../../components/ui/button";
import {
  ZERI_C,
  ZeriChip,
  ZeriSelect,
  ZeriToggle,
} from "./zeriUi";
import {
  appendChild,
  childJoiner,
  compileUiTree,
  describeUiTree,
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

  const typeOptions = Object.entries(registry.types).map(([key, spec]) => ({ value: key, label: `${spec.label || key}`, }));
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
    const label = group
      ? `分组(${node.children.length})`
      : (() => {
          try {
            return registry.summary(node as ZeriUiLeaf) || node.type;
          } catch {
            return node.type;
          }
        })();
    return (
      <div key={key} style={{ marginLeft: depth ? 14 : 0, marginTop: 4 }}>
        <div
          style={{
            display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
            border: `1px solid ${isSel ? ZERI_C.accent : ZERI_C.border}`,
            background: node.negate ? "rgba(229,72,77,.06)" : isSel ? "rgba(212,175,55,.06)" : "transparent",
            borderRadius: 8, padding: "5px 8px",
          }}
        >
          {index > 0 ? (
            <ZeriSelect
              label={`${label}的条件连接方式`}
              value={childJoiner(node)}
              options={joinerOptions}
              width={74}
              onChange={(v) => setNode(path, (n) => ({ ...n, joiner: v as ZeriJoiner }))}
            />
          ) : (
            <span style={{ width: 74, fontSize: 11, color: ZERI_C.dim }}>{group ? "分组" : "首条"}</span>
          )}
          <ShadcnButton unstyled type="button" aria-pressed={isSel} aria-label={`选择${label}`}
            onClick={() => setSelected(path)}
            style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 120px", minWidth: 0, padding: 0, border: 0, background: "transparent", textAlign: "left", cursor: "pointer" }}>
            <span style={{ fontSize: 12, color: node.negate ? ZERI_C.danger : ZERI_C.text, fontWeight: group ? 700 : 400, flex: "1 1 120px", wordBreak: "break-all" }}>
              {node.negate ? "非 " : ""}
              {label}
              {node.enabled === false ? <span style={{ color: ZERI_C.dim }}>（停用）</span> : null}
            </span>
            {!group && !compact ? <span style={{ fontSize: 11, color: ZERI_C.dim }}>{node.type}</span> : null}
          </ShadcnButton>
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 3, marginLeft: 76 }}>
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
            typeKey={node.type}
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
    <div>
      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <ZeriSelect label="征象类型" value={addType} options={typeOptions} width={168} onChange={(v) => setAddType(String(v))} />
        <ZeriChip text="+ 添加条件" onClick={doAddLeaf} />
        <ZeriChip text="+ 添加分组" onClick={doAddGroup} />
        <span style={{ fontSize: 11, color: ZERI_C.dim }}>
          启用 {outcome.enabledLeaves} 条{outcome.disabledLeaves ? ` · 停用 ${outcome.disabledLeaves} 条` : ""}
        </span>
      </div>
      <div>{renderRow(tree, [], 0, 0)}</div>
      <div style={{ marginTop: 8, fontSize: 12 }}>
        {outcome.ok ? (
          <div style={{ color: ZERI_C.ok }}>
            {outcome.enabledLeaves} 条条件可搜索
          </div>
        ) : (
          <div style={{ color: ZERI_C.danger }}>条件有误：{outcome.error}</div>
        )}
      </div>
    </div>
  );
}

/** 树文本（快照与面板共用）。 */
export function conditionTreeLines(registry: ZeriConditionRegistry, tree: ZeriUiNode): string[] {
  return describeUiTree(registry, tree);
}

// ─────────────────────── 参数表单（原版 ConditionParamsForm 的移动端等价物） ───────────────────────
function LeafParamsForm({ spec, typeKey, params, onChange }: {
  spec?: ZeriConditionTypeSpec;
  typeKey: string;
  params: Record<string, unknown>;
  onChange: (params: Record<string, unknown>) => void;
}) {
  if (!spec) {
    return <div style={{ marginLeft: 76, fontSize: 12, color: ZERI_C.danger }}>条件类「{typeKey}」不在注册表中</div>;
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
  } catch (error: any) {
    validateError = String(error?.message ?? error);
  }
  return (
    <div style={{ marginLeft: 76, marginTop: 6, padding: "8px 10px", border: `1px dashed ${ZERI_C.border}`, borderRadius: 8 }}>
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
              <XQInput
                size="small"
                type="number"
                aria-label={f.label || f.key}
                value={value === undefined || value === null ? "" : String(value)}
                min={f.min}
                max={f.max}
                step={f.step || 1}
                aria-invalid={empty ? "true" : undefined}
                onChange={(e) => patch(f.key, e.target.value === "" ? "" : Number(e.target.value))}
                style={{ width: 90 }}
              />
              {empty ? <span style={{ color: ZERI_C.danger, fontSize: 11, marginLeft: 6 }}>不能留空（留空按 0/内置默认求值）</span> : null}
            </div>
          );
        } else if (f.kind === "time") {
          control = (
            <XQInput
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
            control = <span style={{ fontSize: 11, color: ZERI_C.dim }}>动态选项（{JSON.stringify(value ?? [])}）</span>;
          } else {
            control = (
              <span role="group" aria-label={f.label || f.key} style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                {options.map((o: any) => {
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
            control = <span style={{ fontSize: 11, color: ZERI_C.dim }}>该字段无静态选项（保持现值 {JSON.stringify(value ?? null)}）</span>;
          } else {
            control = <ZeriSelect label={f.label || f.key} value={value as any} options={options} width={150} onChange={(v) => patch(f.key, v)} />;
          }
        }
        return (
          <div key={`${f.key}_${idx}`} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 5 }}>
            {f.kind !== "toggle" ? (
              <span style={{ fontSize: 11, color: ZERI_C.dim, minWidth: 74, textAlign: "right" }} title={f.hint || undefined}>
                {f.label || f.key}
              </span>
            ) : null}
            <div style={{ flex: "1 1 160px" }}>{control}</div>
          </div>
        );
      })}
      {numberError ? <div style={{ fontSize: 11, color: ZERI_C.danger }}>{numberError}</div> : null}
      {validateError ? <div style={{ fontSize: 11, color: ZERI_C.danger }}>「{spec.label || typeKey}」条件：{validateError}</div> : null}
    </div>
  );
}
