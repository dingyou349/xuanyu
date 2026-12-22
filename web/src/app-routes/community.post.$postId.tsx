import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/community/post/$postId")({
  component: function CommunityPostRoute() {
    const { postId } = Route.useParams();
    return useAppRouteView("community", { postId });
  },
});
