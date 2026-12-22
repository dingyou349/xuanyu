import { createFileRoute } from "@tanstack/react-router";
import { About } from "../../pages/About";

export const Route = createFileRoute("/en/about")({
  component: EnAboutRoute,
});

function EnAboutRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <About locale={resolved.locale} copy={copy} />;
}
