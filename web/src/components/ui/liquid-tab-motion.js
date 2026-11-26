import { animateUi } from "../../design/motion";

/** Shared without importing React so the main app and the isolated PC frame
 * can each use their own React instance. */
export function animateLiquidTab(event) {
  if (event.propertyName !== "transform" || event.target !== event.currentTarget) return;
  const surface = event.currentTarget.querySelector(".xy-tab-indicator-surface");
  // A queued transition can arrive after an overlay has hidden its tabs.
  if (!surface?.getClientRects().length) return;
  const vertical = event.currentTarget.parentElement?.getAttribute("data-orientation") === "vertical";
  animateUi(surface, {
    transform: [null, vertical ? "scale(0.97, 1.06)" : "scale(1.06, 0.97)", "none"],
  }, {
    duration: "--xy-tab-motion",
    ease: "--xy-tab-ease",
    onComplete: () => surface.style.removeProperty("transform"),
  });
}

export function createLiquidTabIndicator(React, tabs) {
  return function SharedTabIndicator() {
    const [node, setNode] = React.useState(null);
    React.useEffect(() => {
      if (!node) return undefined;
      node.addEventListener("transitionrun", animateLiquidTab);
      return () => node.removeEventListener("transitionrun", animateLiquidTab);
    }, [node]);
    return React.createElement(tabs.Indicator, {
      "data-slot": "tab-indicator", "aria-hidden": "true", className: "xy-tab-indicator",
      ref: setNode,
      style: ({ activeTabPosition, activeTabSize }) => {
        if (!activeTabPosition || !activeTabSize || activeTabSize.width <= 0 || activeTabSize.height <= 0) return {};
        const { left, top } = activeTabPosition;
        const { width, height } = activeTabSize;
        return {
          transform: `translate3d(${left}px, ${top}px, 0) scale(${width / 100}, ${height / 100})`,
          borderRadius: `${Math.min(50, 50 * height / width)}px / 50px`,
        };
      },
    }, React.createElement("span", { className: "xy-tab-indicator-surface" }));
  };
}
