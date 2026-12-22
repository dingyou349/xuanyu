import "@/styles/modules/astrodata/astrodata.css";
import { Button, buttonVariants } from "@/components/ui/button";
import React, { useRef, useEffect, useCallback } from "react";
import type { ThemeId } from "../theme";
import { type UserProfile, getStoredProfiles, saveProfile, setActiveProfileId } from "../profile/profileManager";
import { triggerHaptic, openExternalUrl } from "../platform/tauriBridge";
import { resolveAssetUrl } from "../utils/assetPath";
import type { PaperTone } from "../shell/appearance";
import { OPEN_SOURCE_META } from "../../../shared/legal/openSourceNotices";

import {readFrameHostZoom,frameCounterZoom,frameMinHeight,needsCounterZoom} from "./astrodataOriginalFrame";

export interface AstrodataViewProps {
  theme?: ThemeId;
  paperTone?: PaperTone;
  onNavigateBack?: () => void;
  onProfileImported?: (profile: UserProfile) => void;
  notice?: (msg: string) => void;
}

function normalizeZone(z: unknown): string {
  if (z === undefined || z === null || z === "") return "+08:00";
  if (typeof z === "number" || (!isNaN(Number(z)) && typeof z !== "string")) {
    const zNum = Number(z);
    const sign = zNum >= 0 ? "+" : "-";
    const absZ = Math.abs(zNum);
    const hrs = String(Math.floor(absZ)).padStart(2, "0");
    const mins = String(Math.round((absZ % 1) * 60)).padStart(2, "0");
    return `${sign}${hrs}:${mins}`;
  }
  const str = String(z).trim();
  // "+01:00:00", "-05:00:00", "+00:25:26", "+05:30"
  const m = str.match(/^([+-])?(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m) {
    const sign = m[1] || "+";
    const hh = m[2].padStart(2, "0");
    const mm = m[3];
    return `${sign}${hh}:${mm}`;
  }
  const m2 = str.match(/^([+-])?(\d{1,2})$/);
  if (m2) {
    const sign = m2[1] || "+";
    const hh = m2[2].padStart(2, "0");
    return `${sign}${hh}:00`;
  }
  return str.startsWith("+") || str.startsWith("-") ? str : `+${str}`;
}

function parseCoordinate(val: unknown, dmsStr: unknown, isLat: boolean): number {
  if (typeof val === "number" && !isNaN(val)) return Number(val.toFixed(6));
  if (val !== undefined && val !== null && val !== "" && !isNaN(Number(val))) {
    return Number(Number(val).toFixed(6));
  }
  if (dmsStr) {
    const s = String(dmsStr).trim().toLowerCase();
    const m = s.match(/^(\d+)([nsew])(\d+)?/);
    if (m) {
      const deg = parseInt(m[1], 10);
      const min = m[3] ? parseInt(m[3], 10) : 0;
      const dir = m[2];
      const dec = deg + min / 60;
      const finalVal = (dir === "s" || dir === "w") ? -dec : dec;
      return Number(finalVal.toFixed(6));
    }
    const num = Number(dmsStr);
    if (!isNaN(num)) return Number(num.toFixed(6));
  }
  return isLat ? 39.9 : 116.4;
}

export function AstrodataView({
  theme = "ink",
  paperTone = "xuan",
  onNavigateBack,
  onProfileImported,
  notice,
}: AstrodataViewProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // 计算明暗外观与具体主题标识。宿主 v2 只传 ink/paper，内嵌 50MB 数据库仍是旧主题 id：
  // ink→obsidian、paper→moonlit 是两套系统之间唯一的映射，不能把 ink/paper 直接塞进 iframe。
  let normalizedTheme = theme;
  if (theme === "ink") normalizedTheme = "obsidian";
  if (theme === "paper") normalizedTheme = "moonlit";
  if (theme === "suxue") normalizedTheme = "moonlit";
  if (theme === "xingqiong") normalizedTheme = "ios26";
  const isLight = normalizedTheme === "moonlit";
  const themeMode = isLight ? "light" : "dark";
  const framePaperTone = isLight ? paperTone : null;
  // The embedded 50MB offline database must not reload whenever shell theme switches.
  const stableSrc=useRef<string|null>(null);
  if(stableSrc.current===null){
    const params = new URLSearchParams({ theme: normalizedTheme });
    if (framePaperTone === "snow") params.set("paperTone", framePaperTone);
    stableSrc.current=resolveAssetUrl(`astrodata/index.html?${params}`);
  }
  const zoomRef=useRef(1);
  const counterRef=useRef(false);
  const targetOrigin =
    typeof window !== "undefined" && window.location.origin && window.location.origin !== "null"
      ? window.location.origin
      : "";
  const syncZoom=useCallback((force=false)=>{
    const zoom=readFrameHostZoom();
    if(!force&&zoomRef.current===zoom)return;
    zoomRef.current=zoom;
    const frame=iframeRef.current;
    if(!frame)return;
    try{
      frame.style.zoom="";
      counterRef.current=needsCounterZoom(frame,zoom);
      frame.style.zoom=counterRef.current?frameCounterZoom(zoom):"";
    }catch{counterRef.current=false}
    if(targetOrigin){
      frame.contentWindow?.postMessage({type:"astrodata:setZoom",zoom:counterRef.current?zoom:1},targetOrigin);
    }
  },[targetOrigin]);
  const onFrameLoad=useCallback(()=>{
    syncZoom(true);
  },[syncZoom]);
  useEffect(()=>{
    const observer=typeof MutationObserver!=="undefined"?new MutationObserver(()=>syncZoom(false)):null;
    observer?.observe(document.documentElement,{attributes:true,attributeFilter:["style"]});
    const onResize=()=>syncZoom(false);
    window.addEventListener("resize",onResize);
    syncZoom(true);
    return()=>{observer?.disconnect();window.removeEventListener("resize",onResize)};
  },[syncZoom]);

  const postTheme = useCallback(() => {
    if (targetOrigin && iframeRef.current && iframeRef.current.contentWindow) {
      try {
        iframeRef.current.contentWindow.postMessage(
          {
            type: "astrodata:setTheme",
            theme: normalizedTheme,
            themeMode,
            paperTone: framePaperTone,
          },
          targetOrigin
        );
      } catch {}
    }
  }, [normalizedTheme, themeMode, framePaperTone, targetOrigin]);

  // 处理 iframe 内部发来的导入或外链事件
  const handleMessage = useCallback(
    (e: MessageEvent) => {
      const data = e.data;
      // Enforce both exact source-window AND exact same-origin check (reject null/cross-origin frames).
      if (!targetOrigin || e.origin !== targetOrigin) return;
      if (!iframeRef.current?.contentWindow || e.source !== iframeRef.current.contentWindow) return;
      if (!data || !data.type) return;

      // 1. 导入名人命盘
      if (data.type === "astrodata:importChart" && data.chart) {
        triggerHaptic("medium");
        const c = data.chart;
        const source = e.source;
        const reply = (status: "imported" | "exists" | "failed") => {
          if (iframeRef.current?.contentWindow !== source) return;
          iframeRef.current.contentWindow.postMessage({
            type: "astrodata:importResult", status,
            requestId: typeof data.requestId === "string" ? data.requestId : undefined,
          }, targetOrigin);
        };

        // 解析生辰
        let birthDate = "2000-01-01";
        let birthTime = "12:00:00";
        if (c.birth) {
          const parts = String(c.birth).trim().split(/\s+/);
          if (parts[0]) {
            const dParts = parts[0].split("-");
            if (dParts.length === 3) {
              const y = dParts[0];
              const m = dParts[1].padStart(2, "0");
              const d = dParts[2].padStart(2, "0");
              birthDate = `${y}-${m}-${d}`;
            } else {
              birthDate = parts[0];
            }
          }
          if (parts[1]) {
            const tParts = parts[1].split(":");
            if (tParts.length >= 2) {
              const h = tParts[0].padStart(2, "0");
              const m = tParts[1].padStart(2, "0");
              const s = (tParts[2] || "00").padStart(2, "0");
              birthTime = `${h}:${m}:${s}`;
            } else {
              birthTime = parts[1].length === 5 ? `${parts[1]}:00` : parts[1];
            }
          }
        }

        // 解析时区（标准化为 +HH:mm 格式，消除秒数对选择器的影响）
        const zoneStr = normalizeZone(c.zone);

        const isFemale =
          c.gender === "female" || c.gender === 0 || c.gender === "0";
        const nameZh =
          c.name_zh || (c.name && /[\u4e00-\u9fa5]/.test(c.name) ? c.name : "");
        const nameEn =
          c.name_en || (c.name && !/[\u4e00-\u9fa5]/.test(c.name) ? c.name : "");
        let displayName = c.name || "名人案卷";
        if (nameZh && nameEn && nameZh !== nameEn) {
          displayName = `${nameZh} (${nameEn})`;
        } else if (nameZh) {
          displayName = nameZh;
        } else if (nameEn) {
          displayName = nameEn;
        }

        const newProfile: UserProfile = {
          id: c.cid ? `astrodata-${c.cid}` : `profile-${Date.now()}`,
          name: displayName,
          gender: isFemale ? "female" : "male",
          category: "名人数据库",
          date: birthDate,
          time: birthTime,
          zone: zoneStr,
          latitude: parseCoordinate(c.gpsLat, c.lat, true),
          longitude: parseCoordinate(c.gpsLon, c.lon, false),
          cityName: c.pos_zh || c.pos || undefined,
          isDst: false,
          notes: `【AstroDatabank ${c.group?.[1] || "AA"}级】${c.memo || ""}`.trim(),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        // A previously imported entry may have been edited by the user.
        // Reuse it without replacing those edits; only create a new id once.
        const existing = getStoredProfiles().find((profile) => profile.id === newProfile.id);
        if (existing) {
          reply("exists");
          setActiveProfileId(existing.id);
          onProfileImported?.(existing);
          notice?.(`命盘【${existing.name}】已存在，已打开原档案。`);
          return;
        }
        void saveProfile(newProfile, null).then((saved) => {
          if (!saved) throw new Error("浏览器存储不可用，资料仅保留在当前页面");
          // The user may have left this page while storage was pending.
          if (iframeRef.current?.contentWindow !== source) return;
          reply("imported");
          setActiveProfileId(newProfile.id);
          onProfileImported?.(newProfile);
          notice?.(`已成功导入名人【${newProfile.name}】至你的档案库，并激活为主命盘！`);
        }).catch((error) => {
          reply("failed");
          notice?.(error instanceof Error ? error.message : String(error));
        });
        return;
      }

      // 2. 外部维基 / 来源链接
      if (data.type === "astrodata:openExternal" && data.url) {
        if(typeof data.url==="string"&&/^https?:\/\//i.test(data.url)){
          openExternalUrl(data.url);
        }
      }
    },
    [onProfileImported, notice, targetOrigin]
  );

  useEffect(() => {
    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
    };
  }, [handleMessage]);

  useEffect(() => {
    postTheme();
  }, [postTheme]);

  return (
    <div
      className={`astrodata-view-container theme-${normalizedTheme}`}
      data-theme={normalizedTheme}
      data-horosa-appearance={isLight ? "light" : "dark"}
      role="region"
      aria-label="名人星盘数据库"
    >
      {/* 离线 SQLite WASM 宿主 iframe */}
      <div className="astrodata-frame-wrapper">
        <iframe
          ref={iframeRef}
          title="Astrodata 名人星盘数据库"
          src={stableSrc.current}
          className="astrodata-embedded-frame"
          onLoad={()=>{postTheme();onFrameLoad();}}
          style={{minHeight:frameMinHeight()}}
        />
      </div>
      <div className="astrodata-actions">
        <a
          className={buttonVariants({ variant: "link", size: "sm" })}
          href={OPEN_SOURCE_META.xingqueRepoUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(event) => {
            event.preventDefault();
            triggerHaptic("medium");
            openExternalUrl(OPEN_SOURCE_META.xingqueRepoUrl);
          }}
        >致谢开源项目「星阙」↗</a>
      </div>
    </div>
  );
}
