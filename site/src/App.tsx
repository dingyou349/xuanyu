import { getCopy } from "./content";
import { resolveRoute } from "./routes";
import { SiteShell } from "./SiteShell";
import { About } from "./pages/About";
import { Changelog } from "./pages/Changelog";
import { Download } from "./pages/Download";
import { Features } from "./pages/Features";
import { Guide } from "./pages/Guide";
import { Home } from "./pages/Home";
import { Legal } from "./pages/Legal";
import { NotFound } from "./pages/NotFound";

export function SiteApp({ pathname }: { pathname: string }) {
  const route = resolveRoute(pathname);
  const copy = getCopy(route.locale);

  let page;
  switch (route.page) {
    case "home":
      page = <Home locale={route.locale} copy={copy} pathname={pathname} />;
      break;
    case "features":
      page = <Features locale={route.locale} copy={copy} />;
      break;
    case "guide":
      page = <Guide locale={route.locale} copy={copy} />;
      break;
    case "download":
      page = <Download locale={route.locale} copy={copy} />;
      break;
    case "changelog":
      page = <Changelog locale={route.locale} copy={copy} />;
      break;
    case "about":
      page = <About locale={route.locale} copy={copy} />;
      break;
    case "legal":
      page = <Legal locale={route.locale} copy={copy} />;
      break;
    default:
      page = <NotFound locale={route.locale} copy={copy} />;
  }

  return <SiteShell pathname={pathname} route={route} copy={copy} page={page} />;
}
