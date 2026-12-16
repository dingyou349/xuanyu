import { createContext } from "react";

/** Shared visibility context so portaled workbench overlays follow hidden/inactive hosts. */
export const WorkbenchVisibility = createContext(true);
