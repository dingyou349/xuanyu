import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/community/invite/$inviteCode")({
  component: function CommunityInviteRoute() {
    const { inviteCode } = Route.useParams();
    return useAppRouteView("community", { inviteCode });
  },
});
