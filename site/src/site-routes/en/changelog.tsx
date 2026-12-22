import { createFileRoute } from "@tanstack/react-router";
import { Changelog } from "../../pages/Changelog";

export const Route = createFileRoute("/en/changelog")({
  component: EnChangelogRoute,
});

function EnChangelogRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Changelog locale={resolved.locale} copy={copy} />;
}
