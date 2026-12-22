import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/xuanshi/")({
  component: function XuanShiIndexRoute() {
    return useAppRouteView("xuanshi");
  },
});
