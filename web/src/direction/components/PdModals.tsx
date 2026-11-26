import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React,{useLayoutEffect,useRef,useState} from 'react';
import {Dialog,DialogOverlay,DialogPopup,DialogPortal,DialogTitle} from '../../components/ui/dialog';
import {useBodyScrollLock} from '../../components/xq-ui/useBodyScrollLock';
import {XQSelect} from '../../components/xq-ui';
import {PdYearsInput} from './PdYearsInput';
import {PdCustomRateInput} from './PdCustomRateInput';
import type { PdEventRow } from '../primaryDirectionEngine';
import type {PdLensPoint} from '../usePdTableLens';
import {primarySourceText} from '../pdOriginalTable';
import {pdSolarArcRegressiveApplies} from '../../ai/original/astro/primaryDirectionSync';
import {
  PD_SCHOOL_PRESET_OPTIONS,
  PD_SCHOOL_PRESET_CUSTOM,
  SUPPORTED_PD_FRAMES,
  PD_FRAME_LABELS,
  SUPPORTED_PD_TIME_KEYS,
  PD_TIME_KEY_LABELS,
  PD_SIGNIFICATOR_OPTIONS,
  PD_PROMISSOR_TYPE_OPTIONS,
  PD_OPTIONAL_COLUMNS,
} from '../directionConstants';
import {parseProjectionChoice,projectionChoices,projectionChoiceValue,type PdGeometry} from '../pdProjectionChoices';
import type {PdAspectSide} from '../pdAspectSide';
import type {PdPointOptions,PdPointOptionKey} from '../pdPointOptions';
import {PD_ASPECT_LATITUDE_LABELS,type PdAspectLatitude} from '../pdAspectLatitude';
import {pdExtensionOptionInertReason} from '../pdExtensionOptions';

export interface PdLensPopoverProps {
  activeLens: {
    row: PdEventRow;
    x: number;
    y: number;
  } | null;
  result:{points?:Record<string,PdLensPoint>;error?:string}|null;
}

function lensAngle(value:unknown,normalize=false){
  if(typeof value!=='number'||!Number.isFinite(value))return '—';
  const v=normalize?((value%360)+360)%360:value;
  const degrees=Math.floor(Math.abs(v)),minutes=Math.round((Math.abs(v)-degrees)*60);
  return `${v<0?'-':''}${degrees}°${String(minutes).padStart(2,'0')}′`;
}
function lensPoint(point:PdLensPoint|undefined,result:PdLensPopoverProps['result']){
  if(result?.error)return `坐标加载失败：${result.error}`;
  if(!result?.points)return '坐标载入中…(hover 稍候)';
  if(!point)return '(引擎点表无此 id)';
  const projection=typeof point.raZ==='number'&&Number.isFinite(point.raZ)&&
    typeof point.declZ==='number'&&Number.isFinite(point.declZ)
    ?` · 投影α=${lensAngle(point.raZ)} δ=${lensAngle(point.declZ)}`:'';
  return `λ=${lensAngle(point.lon,true)} β=${lensAngle(point.lat)} · α=${lensAngle(point.ra)} δ=${lensAngle(point.decl)}${projection}`;
}
export function PdLensPopover({ activeLens,result }: PdLensPopoverProps) {
  const ref=useRef<HTMLDivElement>(null);
  const position=useBoundedFloating(ref,activeLens,{margin:8},result);
  if (!activeLens) return null;

  return (
    <div
      ref={ref} role="tooltip"
      className="pd-lens-popover" data-glassy-float
      style={{ top:position.top,left:position.left }}
    >
      <div className="lens-item">
        <strong>迫星</strong> {primarySourceText(activeLens.row.promittorId)}：
        <span>{lensPoint(result?.points?.[activeLens.row.promittorId],result)}</span>
      </div>
      <div className="lens-item">
        <strong>应星</strong> {primarySourceText(activeLens.row.significatorId)}：
        <span>{lensPoint(result?.points?.[activeLens.row.significatorId],result)}</span>
      </div>
      <div className="lens-foot-note">
        引擎坐标与主限天球/表格同源；λβ=黄道 αδ=赤道，投影=β取0。
      </div>
    </div>
  );
}

interface PdResponsiveDialogProps {
  mobile: boolean;
  onClose: () => void;
  backdropClassName: string;
  panelClassName: string;
  panelRef: React.RefObject<HTMLDivElement | null>;
  id: string;
  label: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/** Desktop retains its anchored, non-modal panel; phones use a modal. */
function PdResponsiveDialog({mobile,onClose,backdropClassName,panelClassName,panelRef,id,label,style,children}:PdResponsiveDialogProps) {
  useBodyScrollLock(mobile);
  return (
    <Dialog open modal={mobile} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <div className={`${backdropClassName}${mobile?' mobile-pd-dialog-backdrop':''}`}>
          {(mobile || !style) && <DialogOverlay unstyled className={mobile?'mobile-pd-dialog-overlay':'direction-pd-dialog-overlay'} />}
          <DialogPopup ref={panelRef} id={id} className={panelClassName} style={style} aria-label={label}
            finalFocus={() => document.querySelector<HTMLElement>(mobile ? '.mobile-filter-open-btn' : id==='pd-column-menu' ? '.pd-column-trigger' : '.pd-extension-trigger')}>
            {children}
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}

export interface PdExtensionModalProps {
  isOpen: boolean;
  pdTradConverse:boolean;
  setPdTradConverse:(value:boolean)=>void;
  tradConverseSupported:boolean;
  pdPointOptions:PdPointOptions;
  setPdPointOptions:(options:PdPointOptions)=>void;
  pointOptionsSupported:boolean;
  pdPromAspectLat:PdAspectLatitude;
  setPdPromAspectLat:(value:PdAspectLatitude)=>void;
  aspectLatitudeSupported:boolean;
  pdAspectSide:PdAspectSide;
  setPdAspectSide:(side:PdAspectSide)=>void;
  aspectSideSupported:boolean;
  onClose: () => void;
  pdSignificators: string[];
  setPdSignificators: (sigs: string[]) => void;
  pdPromissorTypes: string[];
  setPdPromissorTypes: (proms: string[]) => void;
  pdAntiscia: boolean;
  setPdAntiscia: (a: boolean) => void;
  pdTerms: boolean;
  pdFramework?:string;
  pdYearDays:0|1;
  setPdYearDays:(value:0|1)=>void;
  pdTimeKey:string;
  pdProjection:string;
  pdGeometry:PdGeometry;
  pdSolarArcRegressive:boolean;
  setPdSolarArcRegressive:(value:boolean)=>void;
  setPdTerms: (t: boolean) => void;
  termsVariant: number;
  setTermsVariant: (v: number) => void;
  pdParallel: boolean;
  setPdParallel: (p: boolean) => void;
  pdRaptParallel: boolean;
  setPdRaptParallel: (r: boolean) => void;
  pdType: number;
  setDirty: (d: boolean) => void;
  onApply: () => void;
}

export function PdExtensionModal({
  isOpen,
  pdTradConverse,setPdTradConverse,tradConverseSupported,
  pdPointOptions,setPdPointOptions,pointOptionsSupported,
  pdPromAspectLat,setPdPromAspectLat,aspectLatitudeSupported,
  pdAspectSide,
  setPdAspectSide,
  aspectSideSupported,
  onClose,
  pdSignificators,
  setPdSignificators,
  pdPromissorTypes,
  setPdPromissorTypes,
  pdAntiscia,
  setPdAntiscia,
  pdTerms,
  setPdTerms,
  pdFramework,
  pdYearDays,
  setPdYearDays,
  pdTimeKey,
  pdProjection,
  pdGeometry,
  pdSolarArcRegressive,
  setPdSolarArcRegressive,
  termsVariant,
  setTermsVariant,
  pdParallel,
  setPdParallel,
  pdRaptParallel,
  setPdRaptParallel,
  pdType,
  setDirty,
  onApply,
}: PdExtensionModalProps) {
  const panelRef=useRef<HTMLDivElement>(null);
  const mobile=useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone,false,{widthFallback:true});
  const [position,setPosition]=useState<{left:number;top:number;above:boolean;arrow:number}|null>(null);
  useLayoutEffect(()=>{
    if(!isOpen){setPosition(null);return;}
    const update=()=>{
      const trigger=document.querySelector<HTMLElement>('.pd-extension-trigger');
      const rect=trigger?.getBoundingClientRect();
      if(mobile||!rect||!rect.width||!rect.height){setPosition(null);return;}
      // Reserve room for the vertical scrollbar on short desktop windows.
      const width=720;
      const workspace=trigger?.closest('.horosa-pd-workspace')?.getBoundingClientRect();
      const minLeft=workspace&&workspace.width>=width?Math.max(8,workspace.left):8;
      const maxRight=workspace&&workspace.width>=width?Math.min(window.innerWidth-8,workspace.right):window.innerWidth-8;
      const left=Math.max(minLeft,Math.min(maxRight-width,(rect.left+rect.right)/2-width/2));
      const below=rect.bottom+19;
      const height=Math.min(panelRef.current?.getBoundingClientRect().height||400,window.innerHeight-16);
      const above=below+height>window.innerHeight-8&&rect.top-19-height>=8;
      const top=above?rect.top-19-height:Math.max(8,Math.min(below,window.innerHeight-height-8));
      const arrow=Math.max(12,Math.min(width-12,(rect.left+rect.right)/2-left));
      setPosition(old=>old?.left===left&&old.top===top&&old.above===above&&old.arrow===arrow?old:{left,top,above,arrow});
    };
    update();window.addEventListener('resize',update);window.addEventListener('scroll',update,true);
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(update);
    if(panelRef.current)observer?.observe(panelRef.current);
    return()=>{observer?.disconnect();window.removeEventListener('resize',update);window.removeEventListener('scroll',update,true);};
  },[isOpen,mobile]);
  if (!isOpen) return null;

  return (
    <PdResponsiveDialog mobile={mobile} onClose={onClose} panelRef={panelRef}
      id="pd-extension-menu" label="主限应星与迫星扩展"
      backdropClassName={`pd-modal-backdrop pd-extension-backdrop${position?' pd-extension-desktop':''}`}
      panelClassName={`pd-modal-dialog pd-extension-dialog${position?' pd-extension-popover':''}${position?.above?' pd-extension-above':''}`}
      style={position?{left:position.left,top:position.top,'--pd-extension-arrow':`${position.arrow}px`} as React.CSSProperties:undefined}>
        <div className="modal-header">
          <DialogTitle unstyled render={<h4 />}>主限应星与迫星扩展</DialogTitle>
          <ShadcnButton unstyled type="button" className="close-btn" aria-label="关闭" onClick={onClose}>
            ✕
          </ShadcnButton>
        </div>
        <div className="modal-body-grid">
          {/* 应星扩展 */}
          <div className="modal-col">
            <div className="col-title">
              <span>应星扩展</span>
              <div className="col-links">
                <ShadcnButton unstyled type="button" onClick={() => { setPdSignificators(PD_SIGNIFICATOR_OPTIONS.filter(o=>!pdExtensionOptionInertReason(pdType,pdProjection,'pdSignificators',o.value)||pdSignificators.includes(o.value)).map(o=>o.value)); setDirty(true); }}>
                  全选
                </ShadcnButton>
                <span>|</span>
                <ShadcnButton unstyled type="button" onClick={() => { setPdSignificators([]); setDirty(true); }}>清空</ShadcnButton>
              </div>
            </div>
            <div className="checks-list">
              {PD_SIGNIFICATOR_OPTIONS.map((o) => (
                <label key={o.value} className="modal-checkbox-row" title={pdExtensionOptionInertReason(pdType,pdProjection,'pdSignificators',o.value)}>
                  <Checkbox
                    disabled={!!pdExtensionOptionInertReason(pdType,pdProjection,'pdSignificators',o.value)&&!pdSignificators.includes(o.value)}
                    checked={pdSignificators.includes(o.value)}
                    onCheckedChange={checked => {
                      const cur = [...pdSignificators];
                      if (checked) cur.push(o.value);
                      else cur.splice(cur.indexOf(o.value), 1);
                      setPdSignificators(cur);
                      setDirty(true);
                    }}
                  />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 迫星扩展 */}
          <div className="modal-col">
            <div className="col-title">
              <span>迫星扩展</span>
              <div className="col-links">
                <ShadcnButton unstyled type="button" onClick={() => { setPdPromissorTypes(PD_PROMISSOR_TYPE_OPTIONS.filter(o=>!pdExtensionOptionInertReason(pdType,pdProjection,'pdPromissorTypes',o.value)||pdPromissorTypes.includes(o.value)).map(o=>o.value)); setDirty(true); }}>
                  全选
                </ShadcnButton>
                <span>|</span>
                <ShadcnButton unstyled type="button" onClick={() => { setPdPromissorTypes([]); setDirty(true); }}>清空</ShadcnButton>
              </div>
            </div>
            <div className="checks-list">
              {PD_PROMISSOR_TYPE_OPTIONS.map((o) => (
                <label key={o.value} className="modal-checkbox-row" title={pdExtensionOptionInertReason(pdType,pdProjection,'pdPromissorTypes',o.value)}>
                  <Checkbox
                    disabled={!!pdExtensionOptionInertReason(pdType,pdProjection,'pdPromissorTypes',o.value)&&!pdPromissorTypes.includes(o.value)}
                    checked={pdPromissorTypes.includes(o.value)}
                    onCheckedChange={checked => {
                      const cur = [...pdPromissorTypes];
                      if (checked) cur.push(o.value);
                      else cur.splice(cur.indexOf(o.value), 1);
                      setPdPromissorTypes(cur);
                      setDirty(true);
                    }}
                  />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 取点与方向 */}
          <div className="modal-col">
            <div className="col-title">
              <span>取点与方向</span>
            </div>
            <div className="checks-list pd-setting-options">
              <div className="pd-setting-select"><span>相位侧</span>
                <XQSelect<PdAspectSide> ariaLabel="相位侧" selectClassName="pd-select" disabled={!aspectSideSupported}
                  value={aspectSideSupported?pdAspectSide:0} portalContainer={panelRef}
                  title="右旋为迫星黄经减相位，左旋为加相位；本体合相只在左旋出现，冲两侧都出"
                  onChange={value=>{setPdAspectSide(value);setDirty(true);}}
                  options={[{value:0,label:'两侧都出'},{value:1,label:'只出右旋'},{value:2,label:'只出左旋'}]}/>
              </div>
              {!aspectSideSupported&&<small>此算法暂不支持相位侧</small>}
              <label className="modal-checkbox-row pd-trad-converse" title={pdType===4?'Field Plane 的迫星点本来就在动；切换传统逆向不改变事件弧':'关闭时采用新式逆向，按原版约定改变运动点'}>
                <Checkbox disabled={!tradConverseSupported||(pdType===4&&pdTradConverse)||
                  (pdType===0&&pdProjection==='horosa_legacy'&&pdTradConverse)||
                  (pdType===0&&pdProjection==='in_zodiaco_abs'&&pdTradConverse)}
                  checked={!tradConverseSupported||pdTradConverse}
                  onCheckedChange={checked =>{setPdTradConverse(checked);setDirty(true);}}/>
                <span>传统逆向</span>
              </label>
              {!tradConverseSupported&&<small>此算法暂不支持新式逆向</small>}
              <div className="pd-point-options">
                {([
                  ['pdIgnoreSigLat','忽略应星黄纬','将应星黄纬视为零'],
                  ['pdIgnorePromLat','忽略迫星黄纬','将迫星黄纬视为零'],
                  ['pdLunarParallax','月亮视差','月亮作迫星时按出生地点修正'],
                  ['pdTruePosition','真位置','本体按几何位置取点，福点随日月同步'],
                ] as [PdPointOptionKey,string,string][]).map(([key,label,help])=>(
                  <label key={key} className="modal-checkbox-row" title={pdType===0&&pdProjection==='horosa_legacy'?'经典原方法的事件弧不读此项，保留先前设置供其他方法使用':pdType===0&&['zodiacal','ra_direct'].includes(pdProjection)&&['pdIgnoreSigLat','pdIgnorePromLat'].includes(key)?'该弧算法的点位投在黄道上，黄纬恒为零':pdType===4&&key==='pdIgnorePromLat'&&pdGeometry==='classic'?'Field Plane 经典口径下相位点照借黄纬':help}>
                    <Checkbox disabled={!pointOptionsSupported||
                      (pdType===1&&!pdPointOptions[key]&&pdProjection==='morinus'&&key==='pdIgnoreSigLat')||
                      (pdType===4&&!pdPointOptions[key]&&((pdProjection==='in_zodiaco_lon'&&(key==='pdIgnoreSigLat'||key==='pdIgnorePromLat'))||
                        (pdProjection==='morinus'&&key==='pdIgnoreSigLat')||
                        (pdGeometry==='classic'&&pdProjection!=='in_zodiaco_lon'&&key==='pdIgnorePromLat')))||
                      (pdType===0&&!pdPointOptions[key]&&
                       ((pdProjection==='horosa_legacy')||
                        (pdProjection==='in_zodiaco_lon'&&(key==='pdIgnoreSigLat'||key==='pdIgnorePromLat'))||
                        (['zodiacal','ra_direct'].includes(pdProjection)&&(key==='pdIgnoreSigLat'||key==='pdIgnorePromLat'))||
                        (pdProjection==='morinus'&&key==='pdIgnoreSigLat')||
                        (['ptolemy','in_zodiaco_abs','regiomontanus','campanus','placidus','topocentric','placidus_under_pole','morinus','horizontal','koch'].includes(pdProjection)&&key==='pdIgnorePromLat'&&pdPromAspectLat===0)))}
                      checked={pointOptionsSupported&&pdPointOptions[key]}
                      onCheckedChange={checked =>{setPdPointOptions({...pdPointOptions,[key]:checked});setDirty(true);}}/>
                    <span>{label}</span>
                  </label>
                ))}
                {!pointOptionsSupported&&<small>此算法暂不支持取点选项</small>}
              </div>
              <label className="modal-checkbox-row pd-solar-regressive" title="真太阳弧或 Van Dam 的负弧改用出生前太阳；其他钥匙不受影响">
                <Checkbox checked={pdSolarArcRegressive}
                  disabled={(!pdSolarArcRegressiveApplies(pdTimeKey)||pdType===0&&pdProjection==='horosa_legacy')&&!pdSolarArcRegressive}
                  onCheckedChange={checked =>{setPdSolarArcRegressive(checked);setDirty(true);}}/>
                <span>逆向弧用出生前太阳</span>
              </label>
              <div className="pd-setting-select"><span>日期年长</span>
                <XQSelect<0|1> ariaLabel="日期年长" selectClassName="pd-select" value={pdYearDays} portalContainer={panelRef}
                  title="整年取周年；零头按实际间隔或 365 / 366 定长年换算"
                  onChange={value=>{setPdYearDays(value);setDirty(true);}}
                  options={[{value:0,label:'实际天数'},{value:1,label:'365 / 366'}]}/>
              </div>
              <div className="pd-setting-select"><span>相位点黄纬</span>
                <XQSelect<PdAspectLatitude> ariaLabel="相位点黄纬" selectClassName="pd-select" value={pdPromAspectLat} portalContainer={panelRef}
                  disabled={(!aspectLatitudeSupported||(pdType===0&&['zodiacal','ra_direct','horosa_legacy'].includes(pdProjection)))&&pdPromAspectLat===0}
                  title={pdType===0&&pdProjection==='horosa_legacy'?'经典原方法的事件弧不读此项':pdType===0&&['zodiacal','ra_direct'].includes(pdProjection)?'该弧算法的点位投在黄道上，相位点黄纬不影响事件弧':'黄道制迫星相位点的黄纬；按宫位仅对有相应宫位度量的算法生效'}
                  onChange={value=>{setPdPromAspectLat(value);setDirty(true);}}
                  options={PD_ASPECT_LATITUDE_LABELS.map((label,value)=>({value:value as PdAspectLatitude,label}))}/>
              </div>
              {!aspectLatitudeSupported&&<small>{pdType===4?'Field Plane 使用借用的实际黄纬，相位点黄纬选项不起作用':'此算法暂不支持相位点黄纬'}</small>}
            </div>
          </div>
          {/* 附加促发 */}
          <div className="modal-col">
            <div className="col-title"><span>附加促发</span></div>
            <div className="checks-list">
              <label className="modal-checkbox-row">
                <Checkbox
                  checked={pdAntiscia}
                  disabled={pdType===0&&pdProjection==='horosa_legacy'&&!pdAntiscia}
                  onCheckedChange={checked => {
                    setPdAntiscia(checked);
                    setDirty(true);
                  }}
                />
                <span>映点</span>
              </label>
              <label className="modal-checkbox-row">
                <Checkbox
                  checked={pdTerms}
                  disabled={pdType===0&&pdProjection==='horosa_legacy'&&!pdTerms}
                  onCheckedChange={checked => {
                    setPdTerms(checked);
                    setDirty(true);
                  }}
                />
                <span>界</span>
              </label>
              {(pdTerms||pdFramework==='bounds'||pdType===2||pdType===3) && (
                <XQSelect<number> ariaLabel="主限界表版本" className="pd-terms-select"
                  selectClassName="pd-select" value={termsVariant} portalContainer={panelRef}
                  onChange={(value) => {
                    setTermsVariant(value);
                    setDirty(true);
                  }} options={[
                    {value:0,label:'埃及界'},
                    {value:1,label:'托勒密界·校勘本'},
                    {value:2,label:'托勒密界·经典传本'},
                    {value:3,label:'迦勒底界'},
                    {value:4,label:'自定义界表（请求级昼夜表）'},
                  ]}/>
              )}
              <label className="modal-checkbox-row">
                <Checkbox
                  checked={pdParallel}
                  disabled={pdType===0&&pdProjection==='horosa_legacy'&&!pdParallel}
                  onCheckedChange={checked => {
                    setPdParallel(checked);
                    setDirty(true);
                  }}
                />
                <span>{pdType === 1 ? '世界平行' : '平行'}</span>
              </label>
              <label className="modal-checkbox-row">
                <Checkbox
                  checked={pdType === 1 && pdRaptParallel}
                  disabled={pdType !== 1}
                  onCheckedChange={checked => {
                    setPdRaptParallel(checked);
                    setDirty(true);
                  }}
                />
                <span title="急动平行需先选择 In Mundo">急动</span>
              </label>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <ShadcnButton unstyled
            type="button"
            className="pd-calc-btn dirty"
            onClick={() => {
              onClose();
              onApply();
            }}
          >
            应用并重新计算
          </ShadcnButton>
        </div>
    </PdResponsiveDialog>
  );
}

export interface PdColumnModalProps {
  isOpen: boolean;
  onClose: () => void;
  visibleCols: string[];
  setVisibleCols: (cols: string[]) => void;
  orbYears: number;
  setOrbYears: (orb: number) => void;
}

export function PdColumnModal({
  isOpen,
  onClose,
  visibleCols,
  setVisibleCols,
  orbYears,
  setOrbYears,
}: PdColumnModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const mobile=useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone,false,{widthFallback:true});
  const [position, setPosition] = useState<{left:number;top:number;above:boolean}|null>(null);
  useLayoutEffect(() => {
    if (!isOpen) { setPosition(null); return; }
    const update = () => {
      const trigger = document.querySelector<HTMLElement>('.pd-column-trigger');
      const rect = trigger?.getBoundingClientRect();
      if (mobile || !rect || !rect.width || !rect.height) {
        setPosition(null);
        return;
      }
      const left = Math.max(8, Math.min(window.innerWidth - 213, rect.right - 205));
      const below = rect.bottom + 19;
      const above = below + 220 > window.innerHeight;
      const top = above ? Math.max(8, rect.top - 239) : below;
      setPosition(current => current?.left === left && current.top === top && current.above === above ? current : {left,top,above});
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => { window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true); };
  }, [isOpen,mobile]);
  if (!isOpen) return null;

  return (
    <PdResponsiveDialog mobile={mobile} onClose={onClose} panelRef={panelRef}
      id="pd-column-menu" label="显示列"
      backdropClassName={`pd-modal-backdrop pd-column-backdrop${position ? ' pd-column-desktop' : ''}`}
      panelClassName={`pd-modal-dialog small pd-column-dialog${position ? ' pd-column-popover' : ''}${position?.above ? ' pd-column-above' : ''}`}
      style={position ? {left:position.left,top:position.top} : undefined}>
        <div className="modal-header">
          <DialogTitle unstyled render={<h4 />}>显示列</DialogTitle>
          <ShadcnButton unstyled type="button" className="close-btn" onClick={onClose}>
            ✕
          </ShadcnButton>
        </div>
        <div className="modal-body-list">
          {PD_OPTIONAL_COLUMNS.map((c) => (
            <label key={c.key} className="modal-checkbox-row">
              <Checkbox
                checked={visibleCols.includes(c.key)}
                onCheckedChange={checked => {
                  const cur = [...visibleCols];
                  if (checked && !cur.includes(c.key)) cur.push(c.key);
                  else if (!checked && cur.includes(c.key)) cur.splice(cur.indexOf(c.key), 1);
                  setVisibleCols(cur);
                }}
              />
              <span>{c.title}</span>
            </label>
          ))}
          <div className="orb-input-group">
            <span>影响期(年)</span>
            <ShadcnInput unstyled
              type="number"
              step={0.25}
              min={0.25}
              max={10}
              defaultValue={orbYears}
              onChange={(e) => {
                // Keep partial numbers such as 0. while the user types. The
                // source applies valid values immediately and clamps on blur.
                const text = e.currentTarget.value;
                const value = Number(text);
                if (text !== '' && Number.isFinite(value) && value >= 0.25 && value <= 10) {
                  setOrbYears(value);
                }
              }}
              onBlur={(e) => {
                const text = e.currentTarget.value;
                const value = text === '' ? 0.25 : Number(text);
                const next = Number.isFinite(value) ? Math.max(0.25, Math.min(10, value)) : 0.25;
                e.currentTarget.value = String(next);
                setOrbYears(next);
              }}
              className="pd-number-input"
            />
          </div>
        </div>
    </PdResponsiveDialog>
  );
}

export interface PdMobileFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  pdPreset: string;
  handlePresetChange: (p: string) => void;
  pdProjection: string;
  setPdProjection: (p: string) => void;
  pdGeometry:PdGeometry;
  setPdGeometry:(value:PdGeometry)=>void;
  pdParallel:boolean;
  pdFrame: string;
  setPdFrame: (f: string) => void;
  pdFramework: string;
  setPdFramework: (f: string) => void;
  pdTimeKey: string;
  setPdTimeKey: (k: string) => void;
  pdTimeKeyCustom: number|null;
  setPdTimeKeyCustom: (v: number|null) => void;
  pdType: number;
  setPdType: (t: number) => void;
  pdDirect: boolean;
  setPdDirect: (d: boolean) => void;
  pdConverse: boolean;
  setPdConverse: (c: boolean) => void;
  pdYears: number;
  setPdYears: (y: number) => void;
  checkPresetSync: (overrides?: any) => void;
  setDirty: (dirty: boolean) => void;
  loading: boolean;
  onOpenExtension: () => void;
  onOpenColumns: () => void;
  onApply: () => void;
}

export function PdMobileFilterDrawer({
  isOpen,
  onClose,
  pdPreset,
  handlePresetChange,
  pdProjection,
  setPdProjection,
  pdGeometry,
  setPdGeometry,
  pdParallel,
  pdFrame,
  setPdFrame,
  pdFramework,
  setPdFramework,
  pdTimeKey,
  setPdTimeKey,
  pdTimeKeyCustom,
  setPdTimeKeyCustom,
  pdType,
  setPdType,
  pdDirect,
  setPdDirect,
  pdConverse,
  setPdConverse,
  pdYears,
  setPdYears,
  checkPresetSync,
  setDirty,
  loading,
  onOpenExtension,
  onOpenColumns,
  onApply,
}: PdMobileFilterDrawerProps) {
  useBodyScrollLock(isOpen);
  const drawerRef=useRef<HTMLDivElement>(null);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <div className="mobile-drawer-backdrop mobile-pd-dialog-backdrop">
          <DialogOverlay unstyled className="mobile-pd-dialog-overlay" />
          <DialogPopup ref={drawerRef} className="mobile-drawer-sheet" aria-modal="true" aria-label="主限法运算参数配置">
        <div className="drawer-header">
          <h3>主限法运算参数配置</h3>
          <ShadcnButton unstyled type="button" className="drawer-close" aria-label="关闭主限参数" onClick={onClose}>
            ✕
          </ShadcnButton>
        </div>
        <div className="drawer-body">
          <div className="drawer-item">
            <label>流派预设</label>
            <XQSelect ariaLabel="手机主限流派预设" selectClassName="pd-mobile-select" value={pdPreset}
              portalContainer={drawerRef} onChange={handlePresetChange}
              options={PD_SCHOOL_PRESET_OPTIONS.map(o=>({...o,disabled:o.value===PD_SCHOOL_PRESET_CUSTOM}))}/>
          </div>
          <div className="drawer-item">
            <label>弧算法</label>
            <XQSelect ariaLabel="手机主限弧算法" selectClassName="pd-mobile-select" portalContainer={drawerRef}
              value={projectionChoiceValue(pdProjection,pdGeometry,{pdtype:pdType,pdFrame,pdParallel})}
              onChange={(value) => {
                const choice=parseProjectionChoice(value);
                setPdProjection(choice.projection);setPdGeometry(choice.geometry);
                checkPresetSync({ pdProjection: choice.projection });
              }} options={projectionChoices({pdtype:pdType,pdFrame,pdParallel})}/>
          </div>
          <div className="drawer-item">
            <label>盘面宫制</label>
            <XQSelect ariaLabel="手机主限盘面宫制" selectClassName="pd-mobile-select" value={pdFrame} portalContainer={drawerRef}
              onChange={(value) => {setPdFrame(value);checkPresetSync({pdFrame:value});}}
              options={SUPPORTED_PD_FRAMES.map(value=>({value,label:PD_FRAME_LABELS[value]||value}))}/>
          </div>
          <div className="drawer-item">
            <label>计算框架</label>
            <XQSelect ariaLabel="手机主限计算框架" selectClassName="pd-mobile-select" value={pdFramework} portalContainer={drawerRef} onChange={mode=>{
              setPdFramework(mode);
              if(mode!=='aspect'&&(pdType===2||pdType===3)){
                setPdType(0);
                checkPresetSync({pdFramework:mode,pdtype:0});
              }else checkPresetSync({pdFramework:mode});
            }} options={[
              {value:'aspect',label:'相位主限（Aspect）'},
              {value:'bounds',label:'界行（ASC × 60界）'},
              {value:'release',label:'释放（Hyleg / Anareta）'},
            ]}/>
          </div>
          <div className="drawer-item">
            <label>时间钥匙 Key</label>
            <XQSelect ariaLabel="手机主限时间钥匙" selectClassName="pd-mobile-select" value={pdTimeKey} portalContainer={drawerRef}
              onChange={(value) => {setPdTimeKey(value);checkPresetSync({pdTimeKey:value});}}
              options={SUPPORTED_PD_TIME_KEYS.map(value=>({value,label:PD_TIME_KEY_LABELS[value]||value}))}/>
          </div>
          {pdTimeKey==='User'&&<div className="drawer-item">
            <label>自定义时钥每年度数</label>
            <PdCustomRateInput label="手机主限自定义时钥每年度数" value={pdTimeKeyCustom}
              onChange={setPdTimeKeyCustom} onDirty={()=>setDirty(true)}/>
          </div>}
          <div className="drawer-item">
            <label>方向模式</label>
            <XQSelect<number> ariaLabel="手机主限方向" selectClassName="pd-mobile-select" value={pdType} portalContainer={drawerRef}
              onChange={(value) => {
                setPdType(value);
                checkPresetSync({pdtype:value});
              }} options={[
                {value:0,label:'In Zodiaco (黄道)'},{value:1,label:'In Mundo (世俗)'},{value:4,label:'Field Plane'},
                {value:2,label:'界限顺时针（TermDirection）',disabled:pdFramework!=='aspect'},
                {value:3,label:'界限逆时针（TermDirection）',disabled:pdFramework!=='aspect'},
              ]}/>
          </div>
          <div className="drawer-item">
            <label>向运开关</label>
            <div style={{ display: 'flex', gap: 16 }}>
              <label><Checkbox aria-label="手机主限顺推"  checked={pdDirect} title={pdType===0&&pdProjection==='horosa_legacy'?'经典原方法的传统计算不读取顺逆开关':''} onCheckedChange={checked => {
                if(!checked&&!pdConverse)return;
                setPdDirect(checked);checkPresetSync({pdDirect:checked?1:0});
              }} /> 顺推 Direct</label>
              <label><Checkbox aria-label="手机主限逆推"  checked={pdConverse} title={pdType===0&&pdProjection==='horosa_legacy'?'经典原方法的传统计算不读取顺逆开关':''} onCheckedChange={checked => {
                if(!checked&&!pdDirect)return;
                setPdConverse(checked);checkPresetSync({pdConverse:checked?1:0});
              }} /> 逆推 Converse</label>
            </div>
          </div>
          <div className="drawer-item">
            <label>年数上限</label>
            <PdYearsInput label="手机主限年数" value={pdYears}
              onChange={setPdYears} onDirty={()=>setDirty(true)}/>
          </div>
          <div className="mobile-pd-extra-actions">
            <ShadcnButton unstyled type="button" className="pd-btn" onClick={onOpenExtension}>扩展设置</ShadcnButton>
            <ShadcnButton unstyled type="button" className="pd-btn" onClick={onOpenColumns}>显示列设置</ShadcnButton>
          </div>
        </div>
        <div className="drawer-footer">
          <ShadcnButton unstyled
            type="button"
            className="drawer-submit-btn"
            disabled={loading}
            onClick={() => {
              onClose();
              onApply();
            }}
          >
            确定并计算
          </ShadcnButton>
        </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
