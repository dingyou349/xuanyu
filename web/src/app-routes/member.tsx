import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/member")({
  component: function MemberRoute() {
    return useAppRouteView("member");
  },
});
