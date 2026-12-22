import { RouterContextProvider } from "@tanstack/react-router";
import { type ReactNode, useEffect, useMemo } from "react";
import { appQueryClient } from "../platform/queryClient";
import { createAppRouter, setActiveAppRouter, type AppRouter } from "../routes/router";

export function AppRouterHost({
  router,
  children,
}: {
  router?: AppRouter;
  children: ReactNode;
}) {
  const localRouter = useMemo(
    () =>
      router
        ? null
        : createAppRouter({
            queryClient: appQueryClient,
          }),
    [router],
  );

  const activeRouter = router ?? localRouter!;

  useEffect(() => {
    setActiveAppRouter(activeRouter);
    void activeRouter.load();
    return () => {
      setActiveAppRouter(null);
      localRouter?.history.destroy();
    };
  }, [activeRouter, localRouter]);

  return (
    <RouterContextProvider router={activeRouter} context={{ queryClient: appQueryClient }}>
      {children}
    </RouterContextProvider>
  );
}
