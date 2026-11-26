import type {BaZiOpt} from "./baziSettings/baziSettingsConstants";

export type BaZiChartStyle="fine"|"simple"|"ancient";
export type BaZiSchoolStyleState={
  currentStyle:BaZiChartStyle;
  restoreStyle:BaZiChartStyle|null;
  userStyleTouched:boolean;
};
/** Port of Windows BaZi.js::onBaziOptChange lines 985-998.
 * School selection changes view only, never overwrites user's saved chart
 * style. Once explicitly chosen, a manual style wins for the entire session.
 */
export function baziStyleOnSchoolChange(
  prev:BaZiOpt,next:BaZiOpt,state:BaZiSchoolStyleState
):{style:BaZiChartStyle;restoreStyle:BaZiChartStyle|null}{
  const prevSchool=prev.school||"zonghe",nextSchool=next.school||"zonghe";
  const {currentStyle,restoreStyle,userStyleTouched}=state;
  if(prevSchool===nextSchool||userStyleTouched)
    return {style:currentStyle,restoreStyle};
  if(nextSchool==="nayin"&&currentStyle!=="ancient")
    return {style:"ancient",restoreStyle:currentStyle};
  if(prevSchool==="nayin"&&restoreStyle)
    return {style:restoreStyle,restoreStyle:null};
  return {style:currentStyle,restoreStyle};
}
