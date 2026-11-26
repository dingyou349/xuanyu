import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useState, useMemo, useEffect, useLayoutEffect, useRef, useId, memo } from "react";
import { WheelColumn } from "./ScrollWheelPicker";
import { WheelPickerDialog,WheelPickerConfirmButton } from "./WheelPickerDialog";
import { XQSelect } from "./xq-ui";
import { Combobox, ComboboxInput, ComboboxItem, ComboboxList } from "./ui/combobox";
import {NumberField,NumberFieldDecrement,NumberFieldGroup,NumberFieldIncrement,NumberFieldInput} from './ui/number-field';
import {searchCities} from "../direction/cities/cityMatch.js";
import {ReturnLocationMap} from "../direction/ReturnLocationMap";
import {ReturnLocationPicker} from "../direction/ReturnLocationPicker";
import cityTradSimpMap from "../direction/cities/cityTradSimpMap.json";
import referenceCities from "../direction/cities/cities.json";
import {
  CHINA_PROVINCES,
  searchRegions,
  findRegionByCoords,
  type RegionSearchResult,
} from "../data/chinaRegions";

export interface SelectedLocation {
  province?: string;
  city: string;
  district?: string;
  fullName: string;
  longitude: number;
  latitude: number;
  zone: string;
}

export interface CityPickerModalProps {
  isOpen: boolean;
  initialCityName?: string;
  initialLongitude?: number;
  initialLatitude?: number;
  initialZone?: string;
  /** Keep selection local until confirmation and preserve the supplied coordinates. */
  staged?: boolean;
  /** Recreate a staged draft from the supplied location each time it opens. */
  resetOnReopen?: boolean;
  /** For time-and-place forms, return the selected offset along with coordinates. */
  applySelectedZone?: boolean;
  /** Hide time-zone controls when the caller uses only the selected coordinates. */
  coordinatesOnly?: boolean;
  timeZoneDate?: string;
  onConfirm: (loc: SelectedLocation) => void;
  onCancel: () => void;
}

// Retain typed drafts for validation; only explicit stepping clamps a value.
// Base UI min/max would normalize before the form can show an invalid draft.
function coordinateDraft(next:number|null,reason:string,limit:number){
  return next===null?null:['increment-press','decrement-press','keyboard','wheel','scrub'].includes(reason)?Math.max(-limit,Math.min(limit,next)):next;
}
function validCoordinateText(text:string,limit:number){
  const value=text.trim().replaceAll('−','-');
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value))&&Math.abs(Number(value))<=limit;
}
function incompleteCoordinateText(text:string){
  const value=text.trim().replaceAll('−','-');
  return value===''||!Number.isFinite(Number(value));
}
function pastedCoordinate(input:HTMLInputElement,text:string){
  return input.value.slice(0,input.selectionStart??input.value.length)+text+input.value.slice(input.selectionEnd??input.value.length);
}

export const CityPickerModal = memo(function CityPickerModal(props:CityPickerModalProps) {
  return props.staged ? <ReturnLocationPicker {...props}/> : <ProfileCityPicker {...props}/>;
});

const ProfileCityPicker = memo(function ProfileCityPicker({
  isOpen,
  initialCityName = "北京",
  initialLongitude = 116.4,
  initialLatitude = 39.9,
  initialZone = "+08:00",
  staged = false,
  onConfirm,
  onCancel,
}: CityPickerModalProps) {
  const customNameId = useId();
  const longitudeId = useId(), latitudeId = useId(), coordinateErrorId = useId();
  // Province index
  const [provinceName, setProvinceName] = useState("北京");
  const [cityName, setCityName] = useState("北京");
  const [districtName, setDistrictName] = useState("东城区");

  // Search query
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  // Custom address entry toggle
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customName, setCustomName] = useState(initialCityName);
  const [customLng, setCustomLng] = useState<number|null>(initialLongitude);
  const [customLat, setCustomLat] = useState<number|null>(initialLatitude);
  const [longitudeTextValid,setLongitudeTextValid]=useState(true),[latitudeTextValid,setLatitudeTextValid]=useState(true);
  const longitudeInput=useRef<HTMLInputElement>(null),latitudeInput=useRef<HTMLInputElement>(null);
  const [textValidationVersion,setTextValidationVersion]=useState(0);
  const [customZone, setCustomZone] = useState(initialZone);
  const [candidate, setCandidate] = useState<SelectedLocation | null>(null);
  const [showMap,setShowMap]=useState(false);
  const [referenceFullCities,setReferenceFullCities]=useState<unknown[]|null>(null);

  // Read after React has committed Base UI's formatting or rejected paste.
  // A microtask in the event handler can run before that commit in a browser.
  useLayoutEffect(()=>{
    if(longitudeInput.current)setLongitudeTextValid(validCoordinateText(longitudeInput.current.value,180));
    if(latitudeInput.current)setLatitudeTextValid(validCoordinateText(latitudeInput.current.value,90));
  },[textValidationVersion,isCustomMode,isOpen]);

  useEffect(()=>{
    if(!isOpen||!staged||referenceFullCities)return;
    let active=true;
    import("../direction/cities/citiesFull.json?raw").then(data=>{
      const cities:unknown=JSON.parse(data.default);
      if(active&&Array.isArray(cities))setReferenceFullCities(cities);
    }).catch(()=>{});
    return()=>{active=false;};
  },[isOpen,staged,referenceFullCities]);

  // Initialize or match from initial props
  useEffect(() => {
    if (isOpen) {
      setSearchQuery("");
      if(staged) setIsCustomMode(false);
      setShowMap(false);
      setCandidate(staged ? {city:initialCityName,fullName:initialCityName,longitude:initialLongitude,latitude:initialLatitude,zone:initialZone} : null);
      setCustomName(initialCityName);
      setCustomLng(initialLongitude);
      setCustomLat(initialLatitude);
      setLongitudeTextValid(true);setLatitudeTextValid(true);
      setCustomZone(initialZone);

      // Try matching initial province/city
      let matchedP = CHINA_PROVINCES[0];
      let matchedC = matchedP.cities[0];
      let matchedD = matchedC.districts?.[0];

      let matchedByCoord = false;
      if (typeof initialLongitude === "number" && typeof initialLatitude === "number") {
        const coordRes = findRegionByCoords(initialLongitude, initialLatitude);
        if (coordRes) {
          const p = CHINA_PROVINCES.find((x) => x.name === coordRes.province);
          const c = p?.cities.find((x) => x.name === coordRes.city);
          const d = c?.districts?.find((x) => x.name === coordRes.district);
          if (p && c) {
            matchedP = p;
            matchedC = c;
            matchedD = d || c.districts?.[0];
            matchedByCoord = true;
          }
        }
      }

      if (!matchedByCoord && initialCityName) {
        outer: for (const p of CHINA_PROVINCES) {
          if (initialCityName.includes(p.name)) {
            matchedP = p;
            matchedC = p.cities[0];
            matchedD = matchedC.districts?.[0];
          }
          for (const c of p.cities) {
            if (initialCityName.includes(c.name)) {
              matchedP = p;
              matchedC = c;
              matchedD = c.districts?.[0];
              if (c.districts) {
                for (const d of c.districts) {
                  if (initialCityName.includes(d.name)) {
                    matchedD = d;
                    break outer;
                  }
                }
              }
              break outer;
            }
            if (c.districts) {
              for (const d of c.districts) {
                if (initialCityName.includes(d.name)) {
                  matchedP = p;
                  matchedC = c;
                  matchedD = d;
                  break outer;
                }
              }
            }
          }
        }
      }

      setProvinceName(matchedP.name);
      setCityName(matchedC.name);
      setDistrictName(matchedD?.name ?? "全城区");
    }
  }, [isOpen, initialCityName, initialLongitude, initialLatitude, initialZone, staged]);

  // Current selected province object
  const curProvince = useMemo(() => {
    return CHINA_PROVINCES.find((p) => p.name === provinceName) || CHINA_PROVINCES[0];
  }, [provinceName]);

  // Current cities in selected province
  const cityItems = useMemo(() => {
    return curProvince.cities.map((c) => ({ label: c.name, value: c.name }));
  }, [curProvince]);

  // Current selected city object
  const curCity = useMemo(() => {
    return curProvince.cities.find((c) => c.name === cityName) || curProvince.cities[0];
  }, [curProvince, cityName]);

  // Current districts in selected city
  const districtItems = useMemo(() => {
    if (curCity.districts && curCity.districts.length > 0) {
      return curCity.districts.map((d) => ({ label: d.name, value: d.name }));
    }
    return [{ label: "全城区", value: "全城区" }];
  }, [curCity]);
  const selectedDistrict = curCity.districts?.find((item) => item.name === districtName);
  const selectedLng = selectedDistrict?.lng ?? curCity.lng;
  const selectedLat = selectedDistrict?.lat ?? curCity.lat;

  // When province changes, default to its first city
  const handleProvinceChange = (pName: string) => {
    setCandidate(null);
    setProvinceName(pName);
    const p = CHINA_PROVINCES.find((item) => item.name === pName) || CHINA_PROVINCES[0];
    const firstCity = p.cities[0];
    setCityName(firstCity.name);
    if (firstCity.districts && firstCity.districts.length > 0) {
      setDistrictName(firstCity.districts[0].name);
    } else {
      setDistrictName("全城区");
    }
  };

  // When city changes, default to its first district
  const handleCityChange = (cName: string) => {
    setCandidate(null);
    setCityName(cName);
    const c = curProvince.cities.find((item) => item.name === cName) || curProvince.cities[0];
    if (c.districts && c.districts.length > 0) {
      setDistrictName(c.districts[0].name);
    } else {
      setDistrictName("全城区");
    }
  };

  // Province items for roller
  const provinceItems = useMemo(() => {
    return CHINA_PROVINCES.map((p) => ({ label: p.name, value: p.name }));
  }, []);

  // Search results
  const searchResults = useMemo(() => {
    if(!staged)return searchRegions(searchQuery);
    return searchCities(searchQuery,[referenceCities,...(referenceFullCities?[referenceFullCities]:[])],cityTradSimpMap,80).map(city=>({
      title:city.en&&city.en.toLowerCase()!==city.name.toLowerCase()?`${city.name} (${city.en})`:city.name,
      subtitle:city.region,city:city.name,lat:city.lat,lng:city.lng,zone:initialZone,
    }));
  }, [searchQuery,staged,referenceFullCities,initialZone]);

  const handleSelectSearchResult = (res: RegionSearchResult) => {
    if (res.province) setProvinceName(res.province);
    if (res.city) setCityName(res.city);
    if (res.district) setDistrictName(res.district);

    const location = {
      province: res.province,
      city: res.city || res.title,
      district: res.district,
      fullName: res.title,
      longitude: staged ? res.lng : Number(res.lng.toFixed(4)),
      latitude: staged ? res.lat : Number(res.lat.toFixed(4)),
      zone: res.zone,
    };
    if(staged){setCandidate(location);setSearchQuery("");setIsCustomMode(false);}
    else onConfirm(location);
  };

  const validLongitude=longitudeTextValid&&customLng!==null&&Number.isFinite(customLng)&&Math.abs(customLng)<=180;
  const validLatitude=latitudeTextValid&&customLat!==null&&Number.isFinite(customLat)&&Math.abs(customLat)<=90;
  const validCoordinates=validLongitude&&validLatitude;
  const handleConfirm = () => {
    if (isCustomMode) {
      if(!validCoordinates)return;
      onConfirm({
        city: customName,
        fullName: customName,
        longitude: Number(customLng),
        latitude: Number(customLat),
        zone: customZone,
      });
      return;
    }

    if(staged && candidate){onConfirm(candidate);return;}

    const isDirectMunicipality = ["北京", "天津", "上海", "重庆"].includes(provinceName);
    const fullName = isDirectMunicipality
      ? `${provinceName} ${districtName === "全城区" ? "" : districtName}`.trim()
      : `${provinceName} ${cityName} ${districtName === "全城区" ? "" : districtName}`.trim();

    onConfirm({
      province: provinceName,
      city: cityName,
      district: districtName === "全城区" ? undefined : districtName,
      fullName,
      longitude: Number(selectedLng.toFixed(4)),
      latitude: Number(selectedLat.toFixed(4)),
      zone: "+08:00",
    });
  };

  return (
    <WheelPickerDialog open={isOpen} onCancel={onCancel} label={staged?"返照地点选择":"出生地点与城市滚动选择器"} className="city-picker-sheet">
        {/* Header Bar */}
        <div className="wheel-picker-header">
          <ShadcnButton unstyled type="button" className="picker-btn-cancel" onClick={onCancel}>
            取消
          </ShadcnButton>
          <span className="picker-title">{staged?"经纬度查找":"出生地点选择"}</span>
          <WheelPickerConfirmButton unstyled type="button" className="picker-btn-confirm" onClick={handleConfirm} disabled={isCustomMode&&!validCoordinates}>
            确定
          </WheelPickerConfirmButton>
        </div>

        {staged&&<div className="return-map-section">
          <ShadcnButton unstyled type="button" onClick={()=>setShowMap(value=>!value)}>{showMap?"收起地图":"地图选点"}</ShadcnButton>
          {showMap&&<ReturnLocationMap latitude={candidate?.latitude??initialLatitude} longitude={candidate?.longitude??initialLongitude}
            onSelect={point=>{setCandidate({city:point.name||'地图选点',fullName:point.name||'地图选点',latitude:point.latitude,longitude:point.longitude,zone:initialZone});setSearchQuery('');setIsCustomMode(false);}}/>}
        </div>}

        <Combobox<RegionSearchResult> inline={suggestionsOpen && searchQuery.trim().length > 0} open={suggestionsOpen && searchQuery.trim().length > 0} items={searchResults}
          onOpenChange={setSuggestionsOpen}
          value={null} inputValue={searchQuery} onInputValueChange={(value, details) => {
            if (details.reason !== "input-change") { details.cancel(); return; }
            setSearchQuery(value); setSuggestionsOpen(true);
          }}
          onValueChange={(value) => { if (value) handleSelectSearchResult(value); }}
          itemToStringLabel={(value) => value.title} filter={null}>
        {/* Search Bar (对齐图 1:  搜索海外城市 / 国内省市区) */}
        <div className="city-picker-search-bar">
          <div className="city-search-input-wrap">
            <ComboboxInput unstyled
              type="text"
              className="city-search-input"
              placeholder="搜索海外城市、国内省市区（如：朝阳、深圳、东京）"
              aria-label="搜索城市地区"
              onFocus={() => setSuggestionsOpen(true)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) { event.preventBaseUIHandler(); return; }
                if (event.key === "Escape" && suggestionsOpen && searchQuery.trim()) {
                  event.preventDefault(); event.stopPropagation(); event.preventBaseUIHandler();
                  setSuggestionsOpen(false);
                } else if (event.key === "ArrowDown" && searchQuery.trim()) {
                  setSuggestionsOpen(true);
                } else if (event.key === "Enter" && searchQuery.trim() && !event.currentTarget.getAttribute("aria-activedescendant")) {
                  event.preventDefault();
                }
              }}
            />
            {searchQuery && (
              <ShadcnButton unstyled
                type="button"
                className="clear-search-btn"
                onClick={() => setSearchQuery("")}
                aria-label="清除搜索词"
              >
                ✕
              </ShadcnButton>
            )}
          </div>
        </div>

        {/* Search Results Dropdown List if query present */}
        {suggestionsOpen && searchQuery.trim().length > 0 ? (
          <ComboboxList unstyled className="city-search-results-list">
            {searchResults.length === 0 ? (
              <div className="no-city-results">未找到匹配城市，您可点击「⊕ 自定义地址」手动输入。</div>
            ) : (
              searchResults.map((res, i) => (
                <ComboboxItem unstyled
                  key={`${res.title}-${i}`}
                  className="city-search-item"
                  value={res}
                >
                  <div className="search-item-main">
                    <strong>{res.title}</strong>
                    <small>{res.subtitle}</small>
                  </div>
                  <span className="search-item-choose-badge">选择 ❯</span>
                </ComboboxItem>
              ))
            )}
          </ComboboxList>
        ) : (
          <>
            {/* Sub Bar (对齐图 1: 下方可筛选中国大陆及港、澳、台地区  [⊕ 自定义地址]) */}
            <div className="city-picker-subbar">
              <span className="subbar-tip-text">
                {isCustomMode ? "自定义输入经纬度坐标" : "下方可筛选中国大陆及港、澳、台地区"}
              </span>
              <ShadcnButton unstyled
                type="button"
                className={`custom-address-toggle-btn ${isCustomMode ? "active" : ""}`}
                aria-expanded={isCustomMode}
                onClick={() => setIsCustomMode(!isCustomMode)}
              >
                {isCustomMode ? "◂ 返回省市滚轮" : "⊕ 自定义地址"}
              </ShadcnButton>
            </div>

            {/* Custom Coordinates Entry Mode */}
            {isCustomMode ? (
              <div className="city-custom-entry-box">
                <div className="custom-input-row">
                  <label htmlFor={customNameId}>地点名称</label>
                  <ShadcnInput unstyled
                    id={customNameId}
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="如：自定义观测站、出生地"
                  />
                </div>
                <div className="custom-input-grid">
                  <div className="coordinate-field">
                    <label htmlFor={longitudeId}>经度 (东正西负)</label>
                    <NumberField id={longitudeId} step={.1} value={customLng} onValueChange={(next,details)=>{setCustomLng(coordinateDraft(next,details.reason,180));if(!details.reason.startsWith('input-'))setLongitudeTextValid(next!==null);}}
                      locale="en-US" format={{useGrouping:false,maximumFractionDigits:15}}>
                      <NumberFieldGroup aria-invalid={!validLongitude}>
                        <NumberFieldDecrement aria-label="减少经度" disabled={customLng!==null&&customLng<=-180}/>
                        <NumberFieldInput ref={longitudeInput} aria-invalid={!validLongitude} aria-describedby={!validLongitude?coordinateErrorId:undefined}
                          onChange={event=>{const text=event.currentTarget.value;setLongitudeTextValid(validCoordinateText(text,180));if(incompleteCoordinateText(text))setCustomLng(null);}}
                          onBlur={()=>setTextValidationVersion(version=>version+1)}
                          onPaste={event=>{setLongitudeTextValid(validCoordinateText(pastedCoordinate(event.currentTarget,event.clipboardData.getData('text')),180));setTextValidationVersion(version=>version+1);}}/>
                        <NumberFieldIncrement aria-label="增加经度" disabled={customLng!==null&&customLng>=180}/>
                      </NumberFieldGroup>
                    </NumberField>
                  </div>
                  <div className="coordinate-field">
                    <label htmlFor={latitudeId}>纬度 (北正南负)</label>
                    <NumberField id={latitudeId} step={.1} value={customLat} onValueChange={(next,details)=>{setCustomLat(coordinateDraft(next,details.reason,90));if(!details.reason.startsWith('input-'))setLatitudeTextValid(next!==null);}}
                      locale="en-US" format={{useGrouping:false,maximumFractionDigits:15}}>
                      <NumberFieldGroup aria-invalid={!validLatitude}>
                        <NumberFieldDecrement aria-label="减少纬度" disabled={customLat!==null&&customLat<=-90}/>
                        <NumberFieldInput ref={latitudeInput} aria-invalid={!validLatitude} aria-describedby={!validLatitude?coordinateErrorId:undefined}
                          onChange={event=>{const text=event.currentTarget.value;setLatitudeTextValid(validCoordinateText(text,90));if(incompleteCoordinateText(text))setCustomLat(null);}}
                          onBlur={()=>setTextValidationVersion(version=>version+1)}
                          onPaste={event=>{setLatitudeTextValid(validCoordinateText(pastedCoordinate(event.currentTarget,event.clipboardData.getData('text')),90));setTextValidationVersion(version=>version+1);}}/>
                        <NumberFieldIncrement aria-label="增加纬度" disabled={customLat!==null&&customLat>=90}/>
                      </NumberFieldGroup>
                    </NumberField>
                  </div>
                  {!validCoordinates&&<p className="coordinate-error span-full" id={coordinateErrorId} role="status">请输入完整经纬度：经度 −180～180°，纬度 −90～90°。</p>}
                  <div className="span-full">
                    <XQSelect
                      label="时区"
                      value={customZone}
                      onChange={(val) => setCustomZone(String(val))}
                      options={[
                        { value: "+08:00", label: "UTC +08:00 (中国标准时间/北京时间)" },
                        { value: "+09:00", label: "UTC +09:00 (东京/首尔)" },
                        { value: "+07:00", label: "UTC +07:00 (曼谷/雅加达)" },
                        { value: "+00:00", label: "UTC +00:00 (格林威治/伦敦)" },
                        { value: "-05:00", label: "UTC -05:00 (美东/纽约)" },
                        { value: "-08:00", label: "UTC -08:00 (美西/洛杉矶)" },
                      ]}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* 3-Column Roller Wheel Picker (省份 -> 城市 -> 区县) */
              <div className="wheel-picker-columns-grid city-columns-grid">
                <WheelColumn
                  items={provinceItems}
                  value={provinceName}
                  onChange={handleProvinceChange}
                  ariaLabel="省份选择"
                  className="col-province"
                />
                <WheelColumn
                  items={cityItems}
                  value={cityName}
                  onChange={handleCityChange}
                  ariaLabel="城市选择"
                  className="col-city"
                />
                <WheelColumn
                  items={districtItems}
                  value={districtName}
                  onChange={(value)=>{setCandidate(null);setDistrictName(value);}}
                  ariaLabel="区县选择"
                  className="col-district"
                />
              </div>
            )}

            {/* Selected Location Summary Footer */}
            <div className="wheel-picker-summary-footer city-summary-footer">
              <span className="summary-date-tag">
                {isCustomMode ? customName : staged&&candidate ? candidate.fullName : `${provinceName} · ${cityName} · ${districtName}`}
              </span>
              <span className="summary-sign-tag">
                {isCustomMode ? `${customLng?.toFixed(4)??'—'}°, ${customLat?.toFixed(4)??'—'}° (${customZone})` : staged&&candidate ? `${candidate.longitude.toFixed(4)}°, ${candidate.latitude.toFixed(4)}°` : `E ${selectedLng.toFixed(2)}° · N ${selectedLat.toFixed(2)}° (UTC+08:00)`}
              </span>
            </div>
          </>
        )}
        </Combobox>
    </WheelPickerDialog>
  );
});
