import React from "react";
import { MainNumerologyWorkbench } from "./ShaoziWorkbench";
export function TiebanWorkbench(props: Omit<React.ComponentProps<typeof MainNumerologyWorkbench>, "kind">) {
  return <MainNumerologyWorkbench kind="tieban" {...props} />;
}
