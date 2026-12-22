import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/dianji")({
  component: function DianJiRoute() {
    return useAppRouteView("dianji");
  },
});
