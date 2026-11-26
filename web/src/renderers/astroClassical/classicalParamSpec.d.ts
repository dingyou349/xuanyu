export const CLASSICAL_PARAM_SPEC: Array<{ key: string; backendKey?: string; [key: string]: any }>;
export const CLASSICAL_SPEC_KEYS: string[];
export function specDefaults(): Record<string, any>;
export function specKeysByValueType(type: string): string[];
export function specByKey(key: string): Record<string, any> | undefined;
export function specOptionLabel(key: string, value: any): string;
