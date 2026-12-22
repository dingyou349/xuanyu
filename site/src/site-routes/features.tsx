import { createFileRoute } from "@tanstack/react-router";
import { Features } from "../pages/Features";

export const Route = createFileRoute("/features")({
  component: FeaturesRoute,
});

function FeaturesRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Features locale={resolved.locale} copy={copy} />;
}
