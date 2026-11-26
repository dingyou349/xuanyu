/** Reveal an item inside its own scroller without moving the workbench page. */
export function revealWorkbenchItem(item: HTMLElement, scroller: HTMLElement, vertical = false) {
  const position = vertical ? "scrollTop" : "scrollLeft";
  const start = vertical ? "top" : "left";
  const end = vertical ? "bottom" : "right";
  const bounds = scroller.getBoundingClientRect();
  const target = item.getBoundingClientRect();
  if (target[end] > bounds[end]) scroller[position] += target[end] - bounds[end];
  else if (target[start] < bounds[start]) scroller[position] -= bounds[start] - target[start];
}

/** Reveal a selected tab within its navigation or sheet without scrolling the page. */
export function revealWorkbenchTab(tab: HTMLElement, root: HTMLElement, vertical = false) {
  const overflow = vertical ? "overflowY" : "overflowX";
  let node = tab.closest<HTMLElement>('[role="tablist"]');
  while (node && root.contains(node)) {
    if (/(auto|scroll)/.test(getComputedStyle(node)[overflow])) {
      revealWorkbenchItem(tab, node, vertical);
    }
    if (node === root) break;
    node = node.parentElement;
  }
}
