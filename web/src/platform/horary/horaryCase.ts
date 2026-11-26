/** Metadata identifying a saved horary event in the local archive. */
export function isHoraryCase(value: any): boolean {
  return value?.recordType === "case" && value?.settings?.schema === "divination-horary-v1"
    && value?.settings?.module === "horary";
}
