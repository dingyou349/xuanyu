import { createFileRoute } from "@tanstack/react-router";
import { NotFound } from "../pages/NotFound";

export const Route = createFileRoute("/$")({
  component: NotFoundRoute,
});

function NotFoundRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <NotFound locale={resolved.locale} copy={copy} />;
}
