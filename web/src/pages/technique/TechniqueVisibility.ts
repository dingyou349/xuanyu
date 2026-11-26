import {createContext} from "react";

/** Portals must follow their owning workbench when it is kept mounted but hidden. */
export const TechniqueVisibility = createContext(true);
