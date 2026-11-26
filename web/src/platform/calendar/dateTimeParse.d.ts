export function parseDateTimeMs(value:unknown):number;
export function parseLocalDateTimeMs(value:unknown):number;
export function parseDateTimeParts(value:unknown):{
 year:number;month:number;day:number;hour:number;minute:number;second:number;ms:number;
 hasTime:boolean;isoDateOnly:boolean;offsetMin:number|null;
}|null;
export function toDateOrNull(value:unknown,options?:{local?:boolean}):Date|null;
