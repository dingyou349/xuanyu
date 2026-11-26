import { createElement, lazy, useState, type ComponentType } from "react";

export function resultWorkspace<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let resolved: ComponentType<Props> | undefined;
  let pending: Promise<{ default: ComponentType<Props> }> | undefined;
  const preload = () => pending ??= load().then(component => {
    resolved = component;
    return { default: component };
  }, error => {
    // An unsuccessful speculative load must not block a later selection.
    pending = undefined;
    throw error;
  });
  const Lazy = lazy(preload);

  function Workspace(props: Props) {
    // Keep the selected component type for this mount so its state survives
    // even if it first rendered on the lazy branch.
    const [Loaded] = useState(() => resolved ?? Lazy);
    return createElement(Loaded, props);
  }

  return { Component: Workspace, preload };
}
