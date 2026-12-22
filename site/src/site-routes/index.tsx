import { createFileRoute } from "@tanstack/react-router";
import { Home } from "../pages/Home";

export const Route = createFileRoute("/")({
  component: HomeRoute,
});

function HomeRoute() {
  const { pathname, resolved, copy } = Route.useRouteContext();
  return <Home locale={resolved.locale} copy={copy} pathname={pathname} />;
}
