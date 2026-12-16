import { memo } from "react";
import { ReturnLocationPicker } from "../direction/ReturnLocationPicker";

export interface SelectedLocation {
  province?: string;
  city: string;
  district?: string;
  fullName: string;
  longitude: number;
  latitude: number;
  zone: string;
}

export interface CityPickerModalProps {
  isOpen: boolean;
  initialCityName?: string;
  initialLongitude?: number;
  initialLatitude?: number;
  initialZone?: string;
  /** Keep selection local until confirmation and preserve the supplied coordinates. */
  staged?: boolean;
  /** Recreate a staged draft from the supplied location each time it opens. */
  resetOnReopen?: boolean;
  /** For time-and-place forms, return the selected offset along with coordinates. */
  applySelectedZone?: boolean;
  /** Hide time-zone controls when the caller uses only the selected coordinates. */
  coordinatesOnly?: boolean;
  timeZoneDate?: string;
  onConfirm: (loc: SelectedLocation) => void;
  onCancel: () => void;
}

export const CityPickerModal = memo(function CityPickerModal(props: CityPickerModalProps) {
  return <ReturnLocationPicker {...props} />;
});
