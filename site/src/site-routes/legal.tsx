import { createFileRoute } from "@tanstack/react-router";
import { Legal } from "../pages/Legal";

export const Route = createFileRoute("/legal")({
  component: LegalRoute,
});

function LegalRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Legal locale={resolved.locale} copy={copy} />;
}
