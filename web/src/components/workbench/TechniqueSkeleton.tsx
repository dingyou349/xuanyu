import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import {
  resolveSkeletonPreset,
  type SkeletonFallbackPreset,
  type SkeletonSpec,
} from "./techniqueSkeletonLayout";
import {
  loadAutoSkeletonBlueprint,
  type AutoSkeletonBlueprint,
} from "./autoSkeletonBlueprint";
import "../ui/skeleton.css";
import "./technique-skeleton.css";
import "./auto-skeleton.css";

export type { SkeletonSpec } from "./techniqueSkeletonLayout";

const SkeletonContext = createContext<SkeletonSpec>({});

/** Inherit the active technique without changing the chunk's loading lifecycle. */
export function TechniqueSkeletonProvider({ value, children }: { value?: SkeletonSpec; children: ReactNode }) {
  const inherited = useContext(SkeletonContext);
  return <SkeletonContext.Provider value={value ? { ...inherited, ...value } : inherited}>{children}</SkeletonContext.Provider>;
}

interface TechniqueSkeletonProps extends SkeletonSpec {
  label: string;
  action?: "加载" | "计算";
  className?: string;
  preview?: boolean;
}

const indices = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Engine 1: Replay a self-learned or pre-seeded DOM geometry blueprint 1:1. */
function AutoSkeletonBlueprintView({ blueprint }: { blueprint: AutoSkeletonBlueprint }) {
  return (
    <div
      className="xy-auto-skeleton__canvas"
      style={{ height: `${blueprint.h}px` }}
      aria-hidden="true"
    >
      {blueprint.nodes.map((node, index) => {
        const tx = node.w > 0 ? Math.round((node.x / node.w) * 1000) / 10 : 0;
        const tyPx = Math.round(((node.y / 100) * blueprint.h) * 10) / 10;
        return (
          <div
            key={`${node.k}-${index}`}
            className={
              `xy-auto-skeleton__node xy-auto-skeleton__node--${node.k}`
              + (node.r ? ` xy-auto-skeleton__node--r-${node.r}` : "")
            }
            style={{
              width: `${node.w}%`,
              height: `${node.h}%`,
              translate: `${tx}% ${tyPx}px`,
            }}
          />
        );
      })}
    </div>
  );
}

function LineStack({ count = 3 }: { count?: number }) {
  return (
    <>
      {indices(count).map((index) => (
        <i
          key={index}
          className={
            "xy-skel-line"
            + (index === 0 ? " xy-skel-line--title" : index === count - 1 ? " xy-skel-line--short" : "")
          }
        />
      ))}
    </>
  );
}

/** Engine 3: Minimal 5-primitive Apple fallback stage when no blueprint exists yet. */
function FallbackPrimitive({ preset }: { preset: SkeletonFallbackPreset }) {
  switch (preset.primitive) {
    case "wheel":
      return (
        <div className="xy-skel-wheel">
          <i />
          <span />
        </div>
      );
    case "grid": {
      const cells = preset.ring
        ? indices(16).filter((idx) => ![5, 6, 9, 10].includes(idx))
        : indices(preset.count);
      return (
        <div
          className={"xy-skel-grid" + (preset.ring ? " xy-skel-grid--ring" : "")}
          style={{ "--xy-skel-cols": preset.cols } as CSSProperties}
        >
          {cells.map((cell) => (
            <div
              key={cell}
              className="xy-skel-cell"
              style={preset.ring ? { gridRow: Math.floor(cell / 4) + 1, gridColumn: (cell % 4) + 1 } : undefined}
            >
              <LineStack count={preset.cols >= 7 ? 1 : 2} />
            </div>
          ))}
          {preset.ring ? (
            <div className="xy-skel-cell xy-skel-cell--center">
              <LineStack count={3} />
            </div>
          ) : null}
        </div>
      );
    }
    case "table":
      return (
        <div className="xy-skel-table" style={{ "--xy-skel-cols": preset.cols } as CSSProperties}>
          {indices(preset.rows + 1).map((row) => (
            <div key={row} className="xy-skel-table-row">
              {indices(preset.cols).map((col) => (
                <i key={col} className="xy-skel-line" />
              ))}
            </div>
          ))}
        </div>
      );
    case "cards":
      return (
        <div className={"xy-skel-cards" + (preset.cols === 1 ? " xy-skel-cards--list" : "")}>
          {indices(preset.count).map((idx) => (
            <div key={idx} className="xy-skel-card">
              <LineStack count={3} />
            </div>
          ))}
        </div>
      );
    default:
      return (
        <div className="xy-skel-reading">
          {indices(preset.count).map((idx) => (
            <div key={idx} className="xy-skel-reading-block">
              <LineStack count={4} />
            </div>
          ))}
          {preset.composer ? (
            <div className="xy-skel-composer">
              <LineStack count={2} />
            </div>
          ) : null}
        </div>
      );
  }
}

/** Match pending content without fetching data or replacing an existing result. */
export function TechniqueSkeleton({
  label,
  action = "加载",
  className = "",
  preview = false,
  ...local
}: TechniqueSkeletonProps) {
  const inherited = useContext(SkeletonContext);
  const spec = { ...inherited, ...local };
  const preset = resolveSkeletonPreset(spec);
  const scope = spec.scope ?? "workspace";
  const resolvedBlueprint = !local.layout && scope !== "stage" ? loadAutoSkeletonBlueprint(spec) : null;

  if (resolvedBlueprint) {
    return (
      <section
        className={`xy-auto-skeleton ${className}`.trim()}
        role="status"
        aria-live="polite"
        aria-busy="true"
        data-testid="technique-skeleton"
        data-skeleton-mode="blueprint"
        data-skeleton-source={resolvedBlueprint.source}
        data-skeleton-layout={preset.layout}
        data-skeleton-primitive={preset.primitive}
        data-skeleton-scope={scope}
        data-skeleton-preview={preview ? "true" : undefined}
      >
        <span className="xy-sr-only">正在{action}{label}…</span>
        <AutoSkeletonBlueprintView blueprint={resolvedBlueprint.blueprint} />
      </section>
    );
  }

  const bodyModifier = preset.inspector
    ? " technique-skeleton__body--workbench"
    : preset.sidebar
      ? " technique-skeleton__body--sidebar"
      : "";

  return (
    <section
      className={`technique-skeleton ${className}`.trim()}
      role="status"
      aria-live="polite"
      aria-busy="true"
      data-testid="technique-skeleton"
      data-skeleton-mode="fallback"
      data-skeleton-layout={preset.layout}
      data-skeleton-primitive={preset.primitive}
      data-skeleton-scope={scope}
      data-skeleton-preview={preview ? "true" : undefined}
    >
      <span className="xy-sr-only">正在{action}{label}…</span>
      <div className={`technique-skeleton__body${bodyModifier}`} aria-hidden="true">
        {preset.workbench || preset.sidebar ? (
          <div className="xy-skel-aside">
            <LineStack count={1} />
            {indices(5).map((idx) => (
              <div key={idx} className="xy-skel-field">
                <i className="xy-skel-line xy-skel-line--short" />
                <b />
              </div>
            ))}
          </div>
        ) : null}
        <div className={`technique-skeleton__stage technique-skeleton__stage--${preset.primitive}`}>
          <FallbackPrimitive preset={preset} />
        </div>
        {preset.inspector ? (
          <div className="xy-skel-inspector">
            <div className="xy-skel-tabs"><i /><i /><i /></div>
            <div className="xy-skel-reading-block"><LineStack count={4} /></div>
            <div className="xy-skel-reading-block"><LineStack count={4} /></div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
