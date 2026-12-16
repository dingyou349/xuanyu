import {IndiaTableFields,IndiaTableSelect,useIndiaTableSettings} from '../renderers/vedic/VedicTableControls';
import {indiaTableSettingsStore,type IndiaTablePreferences} from '../platform/india/indiaTableSettings';
import {TRANSIT_PLANET_OPTIONS,TRANSIT_KIND_OPTIONS,TRANSIT_DAY_OPTIONS} from '../platform/india/indiaTableText';
import {TechniqueContentOptions} from './TechniqueContentOptions';
import {INDIA_SNAPSHOT_MODULES} from './indiaTablesMount';

export function IndiaTablesMountOptions({keys,disabled=false}:{keys:readonly string[];disabled?:boolean}){
  const settings=useIndiaTableSettings();
  if(!keys.some(key=>INDIA_SNAPSHOT_MODULES.includes(key)))return null;
  return <section aria-label="印占新增表挂载设置"><h3>印占穿界设置</h3><fieldset disabled={disabled} style={{border:0,padding:0,minWidth:0}}><IndiaTableFields>
    <IndiaTableSelect label="挂载·穿界星" value={settings.transitPlanet} options={TRANSIT_PLANET_OPTIONS} onChange={v=>indiaTableSettingsStore.save({transitPlanet:v as IndiaTablePreferences['transitPlanet']})}/>
    <IndiaTableSelect label="挂载·穿界事件" value={settings.transitKind} options={TRANSIT_KIND_OPTIONS} onChange={v=>indiaTableSettingsStore.save({transitKind:v as IndiaTablePreferences['transitKind']})}/>
    <IndiaTableSelect label="挂载·穿界范围" value={settings.transitDays} options={TRANSIT_DAY_OPTIONS} onChange={v=>indiaTableSettingsStore.save({transitDays:Number(v) as IndiaTablePreferences['transitDays']})}/>
  </IndiaTableFields></fieldset><p>与行运页共用所选项；尚未算出的穿界表会在挂载时补算。</p><TechniqueContentOptions module="indiachart" disabled={disabled}/></section>;
}
