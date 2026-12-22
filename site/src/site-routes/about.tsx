import { createFileRoute } from "@tanstack/react-router";
import { About } from "../pages/About";

export const Route = createFileRoute("/about")({
  component: AboutRoute,
});

function AboutRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <About locale={resolved.locale} copy={copy} />;
}
