import { getCopy } from "./content";
import { resolveRoute } from "./routes";
import { ThemeProvider } from "./theme";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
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

  return (
    <ThemeProvider>
      <div id="top" className={`site flex min-h-screen flex-col site--${route.locale} site--page-${route.page}`}>
        <a className="skip-link" href="#main-content">
          {copy.nav.skipToContent}
        </a>
        <SiteHeader pathname={pathname} locale={route.locale} copy={copy} />
        <main id="main-content" className="min-w-0 flex-[1_0_auto]" tabIndex={-1}>
          {page}
        </main>
        <SiteFooter pathname={pathname} locale={route.locale} copy={copy} />
      </div>
    </ThemeProvider>
  );
}
