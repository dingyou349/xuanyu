import { createFileRoute } from "@tanstack/react-router";
import { useAppRouteView } from "../routes/appRouteOutletContext";

export const Route = createFileRoute("/payment-return")({
  component: function PaymentReturnRoute() {
    return useAppRouteView("payment-return");
  },
});
