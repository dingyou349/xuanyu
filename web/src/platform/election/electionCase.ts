/** Metadata identifying a saved election event in the local archive. */
export function isElectionCase(value: any): boolean {
  return value?.recordType === "case" && value?.settings?.schema === "divination-election-v1"
    && value?.settings?.module === "election";
}
