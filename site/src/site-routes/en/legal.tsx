import { createFileRoute } from "@tanstack/react-router";
import { Legal } from "../../pages/Legal";

export const Route = createFileRoute("/en/legal")({
  component: EnLegalRoute,
});

function EnLegalRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Legal locale={resolved.locale} copy={copy} />;
}
