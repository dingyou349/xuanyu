import {readDirectionSettings,writeDirectionSettings} from './directionSettingsStore';
export type KeypointsMode='soul'|'body';
export function loadKeypointsMode():KeypointsMode{
 return readDirectionSettings().keypointsMode==='body'?'body':'soul';
}
export function saveKeypointsMode(mode:KeypointsMode):void{
 if(mode==='soul'||mode==='body')writeDirectionSettings({keypointsMode:mode});
}
