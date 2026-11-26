/** Metadata identifying a saved mundane event in the local archive. */
export function isMundaneCase(value: any): boolean {
  return value?.recordType === "case" && value?.settings?.schema === "divination-mundane-v1"
    && value?.settings?.module === "mundane";
}
