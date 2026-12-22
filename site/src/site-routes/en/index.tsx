import { createFileRoute } from "@tanstack/react-router";
import { Home } from "../../pages/Home";

export const Route = createFileRoute("/en/")({
  component: EnHomeRoute,
});

function EnHomeRoute() {
  const { pathname, resolved, copy } = Route.useRouteContext();
  return <Home locale={resolved.locale} copy={copy} pathname={pathname} />;
}
