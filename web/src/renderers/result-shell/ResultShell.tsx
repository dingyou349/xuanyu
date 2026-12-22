import "@/styles/modules/result/result.css";
import "@/styles/modules/result/result-ios27.css";
import type { CSSProperties, ReactNode } from "react";
import { ResultStates, type ResultStatesProps } from "./ResultStates";
import { ResultToolbar, type ResultToolbarProps } from "./ResultToolbar";
import { breadcrumbForKind, kindLabelForKind, safeReadRoute } from "./menuMeta";

/**
 * 结果页外壳（E12 一致性收敛件 + E13 三标准）。
 *
 * 40 个 kind 的结果页此前有三套自绘外壳：ResultPanel 全屏特判的自绘顶栏、ResultPanel 统一顶舱、
 * 以及 36 个面板各自复制的 technique-sub-panel + sub-panel-banner。本组件把这三种形态参数化，
 * 迁移时只换调用点、不动类名与 DOM 层级，因此样式与既有测试断言不变。
 *
 * - variant="fullscreen"：全屏特判（七政 / 印度），顶栏= studio-compact-action-bar；
 * - variant="deck"：统一顶舱（本命 / 八字 / 紫微），输出 result-unified-deck（不含外层 section）；
 * - variant="board"：面板自绘外壳（太乙 / 六壬 / 黄历 / 皇极经世 …），默认根类 technique-sub-panel。
 *
 * E13 三标准（模板级，不许面板各写一份）：
 *   1. 标题：`title` 缺省时用菜单名（menuMeta.kindLabelForKind），面板不再硬编码大字；
 *   2. 工具条：`tools` 传 ResultToolbarProps 即渲染统一三动作（复制结论/导出 TXT/重算），
 *      未实现能力按 degradeCopy 三分法说明；
 *   3. 面包屑：`breadcrumb` 缺省自动由路由 + 菜单表派生（首页/分组/主菜单/子页签），禁手写字符串。
 */

export type ResultShellVariant = "fullscreen" | "deck" | "board";

export interface ResultShellProps {
  /** 技法 kind，落到 data-kind 便于测试与样式钩子。 */
  kind: string;
  variant?: ResultShellVariant;
  /** 额外类名，按原样追加，保持既有 CSS 选择器命中。 */
  className?: string;
  /** board 变体的根类名（默认 technique-sub-panel）。 */
  rootClassName?: string;
  /** 根节点内联样式（原作者面板上的 style 原样迁移）。 */
  style?: CSSProperties;
  /** 根节点透传属性（data-* 等既有测试钩子）。 */
  rootAttrs?: Record<string, string | number | undefined>;
  as?: "section" | "main";
  theme?: string;
  ariaLabel?: string;
  testId?: string;

  /* ---------- board 变体 ---------- */
  /** 显式标题；缺省取菜单名。传 false 可关闭 banner 标题。 */
  title?: ReactNode;
  description?: ReactNode;
  bannerClassName?: string;
  /** 工具条节点按原样渲染（不再包一层），调用方自带 .xuanyu-pd-toolbar 等类名。 */
  toolbar?: ReactNode;
  state?: ResultStatesProps | null;
  /** 面包屑：缺省自动派生；false 关闭；ReactNode 覆盖。 */
  breadcrumb?: false | ReactNode;
  /** 统一工具条：对象→ResultToolbar，ReactNode 原样，false/undefined 不渲染。 */
  tools?: false | ResultToolbarProps | ReactNode;
  /** board 变体：把 children 包一层 body。用于根节点是 flex row 的面板，避免面包屑/工具条被排进同一行。 */
  bodyClassName?: string;
  bodyStyle?: CSSProperties;

  /* ---------- fullscreen / deck 变体 ---------- */
  badge?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
  provenance?: ReactNode;
  profileSwitch?: ReactNode;
  aiCapsule?: ReactNode;
  telemetry?: ReactNode;
  toolbarPills?: ReactNode;

  children?: ReactNode;
}

function looksLikeElement(value: unknown): boolean {
  if (Array.isArray(value)) return true;
  return typeof value === "object" && value !== null && "$$typeof" in (value as Record<string, unknown>);
}

/** 面包屑：唯一派生入口（menuMeta.breadcrumbForKind），末段 aria-current=page 不可点。 */
function ResultBreadcrumb({ kind }: { kind: string }) {
  const crumbs = breadcrumbForKind(kind, safeReadRoute());
  return (
    <nav className="result-breadcrumb" data-testid="result-breadcrumb" aria-label="面包屑">
      {crumbs.map((crumb, index) => {
        const last = index === crumbs.length - 1;
        return (
          <span className="result-crumb" key={`${index}-${crumb.label}`}>
            {index > 0 && (
              <span className="result-crumb-sep" aria-hidden="true">
                /
              </span>
            )}
            {crumb.hash && !last ? (
              <a className="result-crumb-link" href={crumb.hash}>
                {crumb.label}
              </a>
            ) : (
              <span className="result-crumb-current" aria-current={last ? "page" : undefined}>
                {crumb.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function ResultShell(props: ResultShellProps) {
  const { kind, variant = "board", className, state, children } = props;
  const title = props.title === undefined ? kindLabelForKind(kind) : props.title;
  // 面包屑统一移除：顶部工作台页头（TechniqueHeader）与侧栏已表明当前位置，
  // 结果区内再放一条「首页 / 分组 / 主菜单」纯属重复占高。
  const crumbNode = null;
  const toolsNode =
    props.tools === false || props.tools === undefined
      ? null
      : looksLikeElement(props.tools)
        ? (props.tools as ReactNode)
        : <ResultToolbar {...(props.tools as ResultToolbarProps)} kind={kind} />;

  if (variant === "deck") {
    return (
      <>
        <div className="result-unified-deck" data-kind={kind}>
          <div className="result-deck-main-row">
            <div className="result-deck-title-col">
              <div className="result-deck-eyebrow-line">
                {props.eyebrow}
                {props.provenance}
              </div>
              <div className="result-deck-title-row">
                <h2 className="result-deck-title">{title}</h2>
                {props.profileSwitch}
              </div>
            </div>
            {props.aiCapsule}
            {props.actions && <div className="result-header-actions">{props.actions}</div>}
          </div>
          <div className="meta result-meta-strip result-deck-meta-bar">
            <div className="deck-meta-group telemetry-group">{props.telemetry}</div>
            <div className="deck-meta-group actions-group">{props.toolbarPills}</div>
          </div>
          {toolsNode && <div className="result-deck-tools">{toolsNode}</div>}
        </div>
        {state && <ResultStates {...state} />}
        {children}
      </>
    );
  }

  if (variant === "fullscreen") {
    const cls = ["card result", className].filter(Boolean).join(" ");
    return (
      <section className={cls} data-theme={props.theme} data-kind={kind}>
        {/* 原 studio-compact-action-bar（badge + 标题 + 切换档案/保存命盘）已移除：
            标题在顶栏，切换档案与保存也在顶栏，整条属重复。 */}
        {toolsNode && <div className="result-shell-tools-row">{toolsNode}</div>}
        {state && <ResultStates {...state} />}
        {children}
      </section>
    );
  }

  const Root = props.as === "main" ? "main" : "section";
  const rootClass = [props.rootClassName ?? "technique-sub-panel", className].filter(Boolean).join(" ");
  // 面板自绘外壳的**标题**条移除：与顶栏重复，且各面板自带的栏内标题更具体。
  //
  // 但 `description` 要单独保留：它是各面板的**口径说明**（推运算法、星历来源、取值前提），
  // 与顶栏不重复 —— 之前连它一起关掉是信息丢失，14 个面板的说明全部消失，
  // 多处测试与帮助文档引用的正是这些文字。
  const showBanner = false;
  return (
    <Root
      className={rootClass}
      style={props.style}
      aria-label={props.ariaLabel}
      data-testid={props.testId}
      data-kind={kind}
      {...props.rootAttrs}
    >
      {crumbNode}
      {showBanner && (
        <div className={props.bannerClassName ?? "sub-panel-banner"}>
          {title && <h3>{title}</h3>}
          {props.description != null && <p>{props.description}</p>}
        </div>
      )}
      {!showBanner && props.description != null && (
        <div className={props.bannerClassName ?? "sub-panel-banner"} data-role="panel-description">
          <p>{props.description}</p>
        </div>
      )}
      {props.toolbar}
      {toolsNode && <div className="result-shell-tools-row">{toolsNode}</div>}
      {state && <ResultStates {...state} />}
      {props.bodyClassName || props.bodyStyle ? (
        <div className={props.bodyClassName} style={props.bodyStyle}>
          {children}
        </div>
      ) : (
        children
      )}
    </Root>
  );
}
