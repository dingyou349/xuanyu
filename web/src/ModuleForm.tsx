/**
 * ModuleForm
 * 
 * Re-exports module definitions, selector modals, and option serializers.
 * Modularized into src/components/moduleForm/ for maintainability.
 */

export {
  baseModules,
  CLIENT_STANDALONE_MODULES,
  DEFAULT_SHORTCUT_KINDS,
} from "./components/moduleForm/moduleConstants";

export {
  ModuleSelector,
  type ModuleSelectorProps,
} from "./components/moduleForm/ModuleSelector";

export {
  OptionInput,
  ModuleOptions,
  serializeOptions,
} from "./components/moduleForm/ModuleOptions";

export {
  CelebrityModal,
  type CelebrityModalProps,
} from "./components/moduleForm/CelebrityModal";

export {
  CustomizeShortcutsModal,
  type CustomizeShortcutsModalProps,
} from "./components/moduleForm/CustomizeShortcutsModal";

export {
  TechniqueSecondaryModal,
  type TechniqueSecondaryModalProps,
} from "./components/moduleForm/TechniqueSecondaryModal";
