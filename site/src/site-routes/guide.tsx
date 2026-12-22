import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "../pages/Guide";

export const Route = createFileRoute("/guide")({
  component: GuideRoute,
});

function GuideRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Guide locale={resolved.locale} copy={copy} />;
}
