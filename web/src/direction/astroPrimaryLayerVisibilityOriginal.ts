/** Original PDSphereEngine frameLayers uses nested circle/label groups.
 * Labels are a global mask intersected with their parent circle. House
 * numbers belong to the separate house layer in the reference engine. */
export type OriginalPrimaryLayerKey=
 "ecliptic"|"equator"|"grid"|"horizon"|"meridian"|
 "primeVertical"|"labels";
export type OriginalPrimaryLayerFlags=Record<OriginalPrimaryLayerKey,boolean>;
export const ORIGINAL_PD_FRAME_DEFAULTS:OriginalPrimaryLayerFlags={
 ecliptic:true,equator:true,grid:true,horizon:true,
 meridian:true,primeVertical:true,labels:true
};
export type OriginalPrimaryGroupKey=Exclude<OriginalPrimaryLayerKey,"labels">|
 "eclipticLabels"|"equatorLabels"|"horizonLabels"|"meridianLabels"|
 "primeVerticalLabels"|"houses"|"houseLabels"|"starfield"|"position";
export function originalPrimaryGroupVisibility(
 flags:OriginalPrimaryLayerFlags,houses:boolean,
 starfield:boolean,position:boolean
):Record<OriginalPrimaryGroupKey,boolean>{
 return {
  ecliptic:flags.ecliptic,grid:flags.grid,equator:flags.equator,
  horizon:flags.horizon,meridian:flags.meridian,
  primeVertical:flags.primeVertical,
  eclipticLabels:flags.ecliptic&&flags.labels,
  equatorLabels:flags.equator&&flags.labels,
  horizonLabels:flags.horizon&&flags.labels,
  meridianLabels:flags.meridian&&flags.labels,
  primeVerticalLabels:flags.primeVertical&&flags.labels,
  houses,houseLabels:houses,starfield,position
 };
}
