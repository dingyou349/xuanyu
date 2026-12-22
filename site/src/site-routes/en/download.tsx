import { createFileRoute } from "@tanstack/react-router";
import { Download } from "../../pages/Download";

export const Route = createFileRoute("/en/download")({
  component: EnDownloadRoute,
});

function EnDownloadRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Download locale={resolved.locale} copy={copy} />;
}
