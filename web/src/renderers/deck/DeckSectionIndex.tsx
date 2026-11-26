import { useRef } from "react";
import { ChevronDown, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function revealSection(target: HTMLElement) {
  const scroller = target.closest<HTMLElement>(".pc-astro-info-stage .astro-natal-deck-scroll, .astro-mobile-overlay .xy-overlay-body");
  if (scroller) {
    const viewport = scroller.getBoundingClientRect();
    const top = target.getBoundingClientRect().top - viewport.top - scroller.clientTop;
    const margin = Number.parseFloat(getComputedStyle(target).scrollMarginBlockStart) || 0;
    scroller.scrollTop += top - margin;
  } else {
    target.scrollIntoView?.({ block: "start" });
  }
  target.querySelector<HTMLElement>("[data-deck-section-title]")?.focus({ preventScroll: true });
}

export function DeckSectionIndex({ name, idPrefix, sections }: {
  name: string;
  idPrefix: string;
  sections: Readonly<Record<string, string>>;
}) {
  const destination = useRef<HTMLElement | null>(null);

  return <nav className="astro-deck-section-index" aria-label={name}>
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button type="button" size="sm" variant="outline" />}>
        <List aria-hidden="true" />{name}<ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent aria-label={name} className="w-48 max-w-full"
        finalFocus={() => {
          const target = destination.current;
          destination.current = null;
          if (!target?.isConnected) return true;
          queueMicrotask(() => revealSection(target));
          return false;
        }}>
        {Object.entries(sections).map(([id, label]) => (
          <DropdownMenuItem key={id} onClick={() => {
            destination.current = document.getElementById(`${idPrefix}-${id}`);
          }}>{label}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  </nav>;
}
