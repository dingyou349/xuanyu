import { createFileRoute } from "@tanstack/react-router";
import { Guide } from "../../pages/Guide";

export const Route = createFileRoute("/en/guide")({
  component: EnGuideRoute,
});

function EnGuideRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Guide locale={resolved.locale} copy={copy} />;
}
