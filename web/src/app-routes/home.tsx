import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/home")({
  component: function HomeRoute() {
    return useAppRouteView("home");
  },
});
