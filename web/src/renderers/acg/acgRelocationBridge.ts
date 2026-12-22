import { navigateAppPath } from "../../routes/router";

export interface AcgRelocationHandoff {
  lat: number;
  lon: number;
  name: string;
}

export const ACG_OPEN_RELOCATION_EVENT = "xuanyu:acg-open-relocation";

let pendingPlace: AcgRelocationHandoff | null = null;

export function setPendingRelocationPlace(place: AcgRelocationHandoff): void {
  pendingPlace = place;
}

export function consumePendingRelocationPlace(): AcgRelocationHandoff | null {
  const next = pendingPlace;
  pendingPlace = null;
  return next;
}

export function peekPendingRelocationPlace(): AcgRelocationHandoff | null {
  return pendingPlace;
}

export function openRelocationForCity(place: AcgRelocationHandoff): void {
  setPendingRelocationPlace(place);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<AcgRelocationHandoff>(ACG_OPEN_RELOCATION_EVENT, { detail: place }));
  }
  navigateAppPath("/chart/result/auxchart/relocation");
}
