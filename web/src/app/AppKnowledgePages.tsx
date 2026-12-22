import { lazy, type RefObject } from "react";
import { dispatchOracleAsk } from "../ai/oracleBridge";
import { WorkspaceChunk } from "../components/WorkspaceChunk";
import type { useTechniqueCalculation } from "../hooks/useTechniqueCalculation";
import { syncProfileToFormInputs } from "../hooks/useTimeStepper";
import { directionProfileKey as profileKey } from "../profile/profileIdentity";
import { setActiveProfileId, type UserProfile } from "../profile/profileManager";
import { normalizeXuanShiSubtab, type Route } from "../routes/appRoute";
import type { PushStackFallbackPage } from "../routes/workbenchNavigationHistory";
import type { PaperTone } from "../shell/appearance";
import type { ThemeId } from "../theme";
import type { Kind, Session } from "../types";

const PlanetariumPage = lazy(() =>
  import("../pages/planetarium/PlanetariumPage").then((m) => ({ default: m.PlanetariumPage })),
);
const AstrodataView = lazy(() =>
  import("../database/AstrodataView").then((m) => ({ default: m.AstrodataView })),
);
const DianJiWorkspace = lazy(() =>
  import("../dianji/DianJiWorkspace").then((m) => ({ default: m.DianJiWorkspace })),
);
const XuanShiView = lazy(() =>
  import("../xuanshi/XuanShiView").then((m) => ({ default: m.XuanShiView })),
);
const VerifyWorkspace = lazy(() =>
  import("../verify/VerifyWorkspace").then((m) => ({ default: m.VerifyWorkspace })),
);

export interface AppKnowledgePagesProps {
  page: string;
  lidianSubtab?: string;
  xuanshiSubtab?: string;
  resolvedTheme: ThemeId;
  paperTone: PaperTone;
  activeProfile: UserProfile;
  setActiveProfile: (profile: UserProfile) => void;
  applyingProfile: { current: boolean };
  session: Session | null;
  kind: Kind;
  astrodataHostRef: RefObject<HTMLDivElement | null>;
  astrodataEdgeRef: RefObject<HTMLDivElement | null>;
  calculateEpoch: { current: number };
  setCalculating: (busy: boolean) => void;
  setWorkspaceWide: (wide: boolean) => void;
  setNotice: (message: string) => void;
  push: (next: Route) => void;
  show: (view: null) => void;
  navigate: (next: string) => void;
  navigatePushStackBack: (fallback: PushStackFallbackPage) => void;
  openAuth: () => void;
  onLaunchTechnique?: (kind: string) => void;
  triggerTechnique: ReturnType<typeof useTechniqueCalculation>["triggerTechnique"];
}

export function AppKnowledgePages({
  page,
  lidianSubtab,
  xuanshiSubtab,
  resolvedTheme,
  paperTone,
  activeProfile,
  setActiveProfile,
  applyingProfile,
  session,
  kind,
  astrodataHostRef,
  astrodataEdgeRef,
  calculateEpoch,
  setCalculating,
  setWorkspaceWide,
  setNotice,
  push,
  show,
  navigate,
  navigatePushStackBack,
  openAuth,
  onLaunchTechnique,
  triggerTechnique,
}: AppKnowledgePagesProps) {
  const isPlanetarium = page === "lidian" && lidianSubtab === "planetarium";
  const isAstrodata = page === "lidian" && lidianSubtab === "astrodata";
  const isVerify = page === "lidian" && lidianSubtab === "verify";

  return (
    <>
      {isPlanetarium && (
        <div className="xy-planetarium-transition">
          <WorkspaceChunk label="星象馆" skeleton={{ page: "planetarium" }}>
            <PlanetariumPage
              theme={resolvedTheme}
              activeProfile={activeProfile}
              onBack={() => navigatePushStackBack("lidian")}
            />
          </WorkspaceChunk>
        </div>
      )}

      {isAstrodata && (
        <div ref={astrodataHostRef} className="xy-astrodata-host">
          <WorkspaceChunk label="名人资料库" skeleton={{ page: "astrodata" }}>
            <AstrodataView
              theme={resolvedTheme}
              paperTone={paperTone}
              onNavigateBack={() => navigatePushStackBack("lidian")}
              onProfileImported={(profile) => {
                setActiveProfile(profile);
                setActiveProfileId(profile.id);
                syncProfileToFormInputs(profile);
                setWorkspaceWide(true);
                push({ page: "chart", step: "result" });
                triggerTechnique(
                  kind,
                  {
                    date: profile.date,
                    time: profile.time,
                    zone: profile.zone,
                    latitude: profile.latitude,
                    longitude: profile.longitude,
                    gender: profile.gender,
                    cityName: profile.cityName,
                    place: profile.cityName,
                  },
                  profile.name,
                  { profileKey: profileKey(profile) },
                );
              }}
              notice={setNotice}
            />
          </WorkspaceChunk>
          <div
            ref={astrodataEdgeRef}
            className="xy-edge-swipe-strip"
            aria-hidden="true"
            data-edge-swipe-ignore="true"
            data-testid="astrodata-edge-swipe-strip"
          />
        </div>
      )}

      {page === "dianji" && (
        <WorkspaceChunk label="典籍书房" skeleton={{ page: "dianji" }}>
          <DianJiWorkspace
            session={session}
            onLogin={openAuth}
            onOpenMemberPage={() => navigate("member")}
            onOpenVerifyPage={() => navigate("/lidian/verify")}
            onAskAiQuote={({ bookTitle, chapterTitle, quote, paraNo }) => {
              const loc = [chapterTitle, paraNo > 0 ? `第 ${paraNo} 段` : ""]
                .filter(Boolean)
                .join(" · ");
              navigate("ai");
              dispatchOracleAsk({
                label: `典籍释读 · 《${bookTitle}》`,
                prompt: `请为我逐层白话释读以下古籍原文，拆解其中核心术数义理、适用前提与今人实务参考（如已挂载命盘请顺带对照分析）：\n\n【出处】《${bookTitle}》${loc ? `（${loc}）` : ""}\n「${quote}」`,
              });
              setNotice(`已携《${bookTitle}》原句进入灵枢问策`);
            }}
            onAskAiTopic={(label, prompt) => {
              navigate("ai");
              dispatchOracleAsk({ label, prompt });
              setNotice(`已携「${label}」进入灵枢问策`);
            }}
            notice={setNotice}
          />
        </WorkspaceChunk>
      )}

      {page === "xuanshi" && (
        <div className="xy-xuanshi-transition">
          <WorkspaceChunk label="中国玄学史" skeleton={{ page: "xuanshi" }}>
            <XuanShiView
              theme={resolvedTheme}
              embedded
              session={session}
              initialSubtab={normalizeXuanShiSubtab(xuanshiSubtab)}
              onLogin={openAuth}
              onAskAiTopic={(label, prompt) => {
                navigate("ai");
                dispatchOracleAsk({ label, prompt });
                setNotice(`已携「${label}」进入灵枢问策`);
              }}
              onProfileImported={(profile, target) => {
                setActiveProfile(profile);
                applyingProfile.current = true;
                try {
                  setActiveProfileId(profile.id);
                } finally {
                  applyingProfile.current = false;
                }
                syncProfileToFormInputs(profile);
                setWorkspaceWide(true);
                if (target === "planetarium") {
                  calculateEpoch.current++;
                  setCalculating(false);
                  push({ page: "lidian", step: "input", subtab: "planetarium" });
                  return;
                }
                const targetKind =
                  target === "astrochart" ? "astrology" : target === "guolao" ? "qizhengkin" : kind;
                if (target) show(null);
                push({
                  page: "chart",
                  step: "result",
                  mode: "natal",
                  ...(target ? { menu: target } : {}),
                });
                triggerTechnique(
                  targetKind,
                  {
                    date: profile.date,
                    time: profile.time,
                    zone: profile.zone,
                    latitude: profile.latitude,
                    longitude: profile.longitude,
                    gender: profile.gender,
                    cityName: profile.cityName,
                    place: profile.cityName,
                  },
                  profile.name,
                  { profileKey: profileKey(profile) },
                );
              }}
              notice={setNotice}
            />
          </WorkspaceChunk>
        </div>
      )}

      {isVerify && (
        <WorkspaceChunk label="验证" skeleton={{ page: "verify" }}>
          <VerifyWorkspace
            onBackToLidian={() => navigatePushStackBack("lidian")}
            onOpenDianjiPage={() => navigate("/dianji")}
          />
        </WorkspaceChunk>
      )}
    </>
  );
}
