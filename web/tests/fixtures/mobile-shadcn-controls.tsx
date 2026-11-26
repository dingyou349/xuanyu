import {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Button} from '../../src/components/ui/button';
import {RadioGroup,RadioGroupItem} from '../../src/components/ui/radio-group';
import {DateTimePickerModal} from '../../src/components/DateTimePickerModal';
import {CityPickerModal,type SelectedLocation} from '../../src/components/CityPickerModal';
import {applyThemeCssVariables,type ThemeId} from '../../src/theme';
import '../../src/styles/entry';

function Preview(){
 const [theme,setTheme]=useState<ThemeId>('paper'),[picker,setPicker]=useState<'time'|'city'|null>(null);
 const [clock,setClock]=useState({date:'2024-02-29',time:'12:34:56'});
 const [location,setLocation]=useState<SelectedLocation>({city:'北京',fullName:'北京',longitude:116.4,latitude:39.9,zone:'+08:00'});
 useEffect(()=>{document.documentElement.dataset.theme=theme;applyThemeCssVariables(theme);},[theme]);
 return <main style={{padding:24,maxWidth:640,margin:'0 auto',display:'grid',gap:20}}>
  <h1>日期与地点</h1>
  <RadioGroup aria-label="预览主题" value={theme} onValueChange={v=>setTheme(v as ThemeId)} style={{display:'flex',gap:20}}>
   <label><RadioGroupItem value="paper"/>宣纸</label><label><RadioGroupItem value="ink"/>墨夜</label>
  </RadioGroup>
  <Button onClick={()=>setPicker('time')}>选择日期和时间</Button>
  <output aria-label="选定日期时间">{clock.date} {clock.time}</output>
  <Button onClick={()=>setPicker('city')}>选择城市和坐标</Button>
  <output aria-label="选定地点">{location.fullName} · {location.longitude}, {location.latitude} · {location.zone}</output>
  <DateTimePickerModal isOpen={picker==='time'} initialValue={clock} onCancel={()=>setPicker(null)} onConfirm={(date,time)=>{setClock({date,time});setPicker(null);}}/>
  <CityPickerModal isOpen={picker==='city'} initialCityName={location.city} initialLongitude={location.longitude} initialLatitude={location.latitude} initialZone={location.zone}
   onCancel={()=>setPicker(null)} onConfirm={value=>{setLocation(value);setPicker(null);}}/>
 </main>;
}
createRoot(document.getElementById('root')!).render(<Preview/>);
