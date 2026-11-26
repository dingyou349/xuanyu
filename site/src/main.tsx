import { createRoot, hydrateRoot } from "react-dom/client";
import { SiteApp } from "./App";
import "./styles/tailwind.css";
import "./styles/theme-colors.css";
import "../../shared/design/motion-tokens.css";
import "./styles/tokens.css";
import "./styles/site.css";
import "../../web/src/styles/v2/motion.css";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root container");

const app = <SiteApp pathname={window.location.pathname} />;
if (container.hasChildNodes()) {
  hydrateRoot(container, app);
} else {
  createRoot(container).render(app);
}
