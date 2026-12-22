import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/lidian")({
  component: Outlet,
});
