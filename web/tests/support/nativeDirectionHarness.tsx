import React, {useEffect, useRef, useState} from 'react';
import {AstroDirectBoard} from '../../src/direction/AstroDirectBoard';
import {directionProfileKey, useDirectionRadix} from '../../src/direction/useDirectionRadix';
import {DEFAULT_PROFILES, type UserProfile} from '../../src/profile/profileManager';
import type {Chart} from '../../src/types';

/** Exercise the real host/controller boundary while rendering the board in tests. */
export function NativeDirectionBoard({chart, activeProfile, onEffectiveChartChange,
  chartBelongsToActiveProfile=true, onActiveTechniqueChange, onSwitchProfile}: {
  chart?: any;
  activeProfile?: UserProfile;
  chartBelongsToActiveProfile?: boolean;
  onEffectiveChartChange?: (chart: Chart | null) => void;
  onActiveTechniqueChange?: (tab: string) => void;
  onSwitchProfile?: () => void;
}) {
  const params=chart?.params || {};
  const fallback=DEFAULT_PROFILES[0];
  const profile=activeProfile || {...fallback, id:'native-fixture', name:chart?.name || fallback.name,
    date:params.date || fallback.date, time:params.time || fallback.time, zone:params.zone || fallback.zone,
    latitude:params.lat ?? params.latitude ?? fallback.latitude,
    longitude:params.lon ?? params.longitude ?? fallback.longitude,
    gender:['female','0','false','女','坤造'].includes(String(params.gender).toLowerCase()) ? 'female' : 'male'} as UserProfile;
  const initialProfileKey=useRef(chart && chartBelongsToActiveProfile ? directionProfileKey(profile) : null);
  const radix=useDirectionRadix({enabled:true,profile,initialChart:chart,initialProfileKey:initialProfileKey.current});
  const [currentTab,setCurrentTab]=useState('primarydirect');
  useEffect(()=>{onEffectiveChartChange?.(radix.chart);},[radix.chart,onEffectiveChartChange]);
  return <AstroDirectBoard radix={radix} currentTab={currentTab} onActiveTechniqueChange={tab=>{
    setCurrentTab(tab);onActiveTechniqueChange?.(tab);
  }} onSwitchProfile={onSwitchProfile}/>;
}
