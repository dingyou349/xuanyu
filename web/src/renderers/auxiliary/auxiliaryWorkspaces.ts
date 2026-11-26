import { resultWorkspace } from "../../components/workbench/resultWorkspace";

const divisional = resultWorkspace(() => import("./AuxiliaryDerivedChartPanel").then(module => module.AuxiliaryDerivedChartPanel));
const derived = resultWorkspace(() => import("./AuxiliaryDerivedLabs").then(module => module.AuxiliaryDerivedLabs));

export const auxiliaryWorkspaces = {
  thirteen: divisional,
  twelve: divisional,
  relocation: derived,
  harmonics: derived,
  draconic: derived,
  acg: resultWorkspace(() => import("../acg/AcgPanel").then(module => module.AcgPanel)),
  dice: resultWorkspace(() => import("./AuxiliaryDicePanel").then(module => module.AuxiliaryDicePanel)),
  horary: resultWorkspace(() => import("./AuxiliaryHoraryPanel").then(module => module.AuxiliaryHoraryPanel)),
  electional: resultWorkspace(() => import("../election/ElectionPanel").then(module => module.ElectionPanel)),
  mundane: resultWorkspace(() => import("../mundane/MundanePanel").then(module => module.MundanePanel)),
  babylonian: resultWorkspace(() => import("../babylon/BabylonPanel").then(module => module.BabylonPanel)),
  transformchart: resultWorkspace(() => import("./transform/TransformChartPanel").then(module => module.TransformChartPanel)),
  zodiacsystems: resultWorkspace(() => import("./zodiac/ZodiacSystemsPanel").then(module => module.ZodiacSystemsPanel)),
};

export function preloadAuxiliaryWorkspace(variant?: string) {
  if (variant && Object.hasOwn(auxiliaryWorkspaces, variant)) {
    void auxiliaryWorkspaces[variant as keyof typeof auxiliaryWorkspaces].preload().catch(() => {});
  }
}
