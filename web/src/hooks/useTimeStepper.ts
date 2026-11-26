import type { UserProfile } from "../profile/profileManager";
import { shiftAstroCivilTime, type AstroCivilStep } from "../renderers/astroSettings/astroCivilStep";

/**
 * 微调出生日期与时间步进
 */
export function stepTimeInput(
  direction: 1 | -1,
  timeStep: string,
  formSelector: string = ".input-card form, form"
): void {
  const form = document.querySelector(formSelector) as HTMLFormElement | null;
  if (!form) return;
  const dateInput = form.elements.namedItem("date") as HTMLInputElement | null;
  const timeInput = form.elements.namedItem("time") as HTMLInputElement | null;
  if (!dateInput || !timeInput || !dateInput.value || !timeInput.value) return;

  const unit = (timeStep === "1M" ? "1mo" : timeStep) as AstroCivilStep;
  let next;
  try { next = shiftAstroCivilTime(dateInput.value, timeInput.value, unit, direction); }
  catch { return; }
  dateInput.value = next.date;
  timeInput.value = next.time;
  dateInput.dispatchEvent(new Event("input", { bubbles: true }));
  dateInput.dispatchEvent(new Event("change", { bubbles: true }));
  timeInput.dispatchEvent(new Event("input", { bubbles: true }));
  timeInput.dispatchEvent(new Event("change", { bubbles: true }));
}

/**
 * 将表单日期时间一键设置为系统当前即时时间
 */
export function setFormToNow(formSelector: string = ".input-card form, form"): void {
  const form = document.querySelector(formSelector) as HTMLFormElement | null;
  if (!form) return;
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const dateInput = form.elements.namedItem("date") as HTMLInputElement | null;
  const timeInput = form.elements.namedItem("time") as HTMLInputElement | null;
  if (dateInput) {
    dateInput.value = `${yyyy}-${mm}-${dd}`;
    dateInput.dispatchEvent(new Event("input", { bubbles: true }));
    dateInput.dispatchEvent(new Event("change", { bubbles: true }));
  }
  if (timeInput) {
    timeInput.value = `${hh}:${min}:${ss}`;
    timeInput.dispatchEvent(new Event("input", { bubbles: true }));
    timeInput.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

/**
 * 同步用户档案到表单输入控件中
 */
export function syncProfileToFormInputs(
  profile: UserProfile,
  formSelector: string = ".input-card form, form"
): void {
  const form = document.querySelector(formSelector) as HTMLFormElement | null;
  if (!form) return;
  const setVal = (fieldName: string, val: any) => {
    const el = form.elements.namedItem(fieldName) as HTMLInputElement | HTMLSelectElement | null;
    if (el) {
      el.value = String(val);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }
  };
  setVal("name", profile.name);
  setVal("date", profile.date);
  setVal("time", profile.time);
  setVal("zone", profile.zone);
  setVal("gender", profile.gender);
  setVal("latitude", profile.latitude);
  setVal("longitude", profile.longitude);
  setVal("cityName", profile.cityName || "");
  setVal("place", profile.cityName || "");
}
