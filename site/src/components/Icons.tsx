import type { ComponentType } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Download,
  ExternalLink,
  Globe,
  Maximize2,
  Menu,
  Minimize2,
  Monitor,
  Moon,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sun,
  X,
  type LucideProps,
} from "lucide-react";

type IconProps = Omit<LucideProps, "ref">;

const wrap =
  (Icon: ComponentType<LucideProps>) =>
  ({ size = 18, strokeWidth = 1.5, ...props }: IconProps) =>
    <Icon size={size} strokeWidth={strokeWidth} aria-hidden focusable={false} {...props} />;

export const MenuIcon = wrap(Menu);
export const CloseIcon = wrap(X);
export const SunIcon = wrap(Sun);
export const BookOpenIcon = wrap(BookOpen);
export const MoonIcon = wrap(Moon);
export const MonitorIcon = wrap(Monitor);
export const GlobeIcon = wrap(Globe);
export const DownloadIcon = wrap(Download);
export const ArrowIcon = wrap(ArrowRight);
export const ExternalIcon = wrap(ExternalLink);
export const SearchIcon = wrap(Search);
export const CheckIcon = wrap(Check);
export const PlusIcon = wrap(Plus);
export const ShieldIcon = wrap(ShieldCheck);
export const PlayIcon = wrap(Play);
export const ExpandIcon = wrap(Maximize2);
export const CollapseIcon = wrap(Minimize2);
