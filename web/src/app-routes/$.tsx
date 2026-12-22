import { createFileRoute, redirect } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/$")({
  beforeLoad: () => {
    throw redirect({ to: "/home", replace: true });
  },
  component: function NotFoundRedirectRoute() {
    return useAppRouteView("home");
  },
});
