import { createFileRoute } from "@tanstack/react-router";
import { Features } from "../../pages/Features";

export const Route = createFileRoute("/en/features")({
  component: EnFeaturesRoute,
});

function EnFeaturesRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Features locale={resolved.locale} copy={copy} />;
}
