import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/xuanshi")({
  component: Outlet,
});
