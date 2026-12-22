import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/xuanshi/$subtab")({
  component: function XuanShiSubtabRoute() {
    const { subtab } = Route.useParams();
    return useAppRouteView("xuanshi", { subtab });
  },
});
