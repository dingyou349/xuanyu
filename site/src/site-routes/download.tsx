import { createFileRoute } from "@tanstack/react-router";
import { Download } from "../pages/Download";

export const Route = createFileRoute("/download")({
  component: DownloadRoute,
});

function DownloadRoute() {
  const { resolved, copy } = Route.useRouteContext();
  return <Download locale={resolved.locale} copy={copy} />;
}
