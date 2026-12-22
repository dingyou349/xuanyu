import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/chart")({
  component: Outlet,
});
