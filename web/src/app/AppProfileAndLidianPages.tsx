import { lazy } from "react";
import { dispatchOracleAsk } from "../ai/oracleBridge";
import { getSessionGeneration, isSessionCurrent, logout } from "../api";
import { WorkspaceChunk } from "../components/WorkspaceChunk";
import { normalizeLidianTab } from "../pages/lidian/lidianTabs";
import type { ProfileEditorEntry } from "../profile/ProfileModal";
import { touchProfileLastUsed, type UserProfile } from "../profile/profileManager";
import type { Route } from "../routes/appRoute";
import { saveWorkbenchDraft, workbenchDraftIdentity } from "../routes/workbenchSession";
import type { ThemeId } from "../theme";
import type { Kind, ModuleDefinition, ResultProvenance, SavedCalculation, Session } from "../types";
import { RetainedPage } from "./RetainedPage";

const ProfileCenter = lazy(() =>
  import("../profile/ProfileCenter").then((m) => ({ default: m.ProfileCenter })),
);
const LidianRootShell = lazy(() =>
  import("../pages/lidian/LidianRootShell").then((m) => ({ default: m.LidianRootShell })),
);

export interface AppProfileAndLidianPagesProps {
  page: string;
  isDesktopLayout: boolean;
  resolvedTheme: ThemeId;
  setTheme: (next: ThemeId) => void;
  activeProfile: UserProfile;
  identityForProfile: (profile: UserProfile) => string;
  session: Session | null;
  generation: number;
  modules: ModuleDefinition[];
  setKind: (next: Kind) => void;
  lidianSubtab?: string;
  setFormDraft: (draft: Record<string, string>) => void;
  setMoreOpen: (open: boolean) => void;
  setProfileEditorEntry: (entry: ProfileEditorEntry | undefined) => void;
  setNotice: (message: string) => void;
  push: (next: Route) => void;
  navigate: (next: string) => void;
  openAuth: () => void;
  openProfileModal: (trigger?: HTMLElement) => void;
  openAiCase: (value: SavedCalculation, source: ResultProvenance) => void;
  openResult: (value: SavedCalculation, source: ResultProvenance) => void;
  prepareSave: (value: SavedCalculation, source: ResultProvenance) => void;
  applyProfileToForm: (profile: UserProfile) => void;
  autoStartTechnique: (
    nextKind: string,
    nextMenu?: string,
    nextSubtab?: string,
    request?: {
      moment?: { date: string; time: string; zone?: string };
      freshProfile?: boolean;
      profileOverride?: UserProfile;
    },
  ) => void;
}

export function AppProfileAndLidianPages({
  page,
  isDesktopLayout,
  resolvedTheme,
  setTheme,
  activeProfile,
  identityForProfile,
  session,
  generation,
  modules,
  setKind,
  lidianSubtab,
  setFormDraft,
  setMoreOpen,
  setProfileEditorEntry,
  setNotice,
  push,
  navigate,
  openAuth,
  openProfileModal,
  openAiCase,
  openResult,
  prepareSave,
  applyProfileToForm,
  autoStartTechnique,
}: AppProfileAndLidianPagesProps) {
  return (
    <>
      {(["profile", "history"] as const).map((profilePage) => (
        <RetainedPage key={profilePage} active={page === profilePage}>
          <div>
            <WorkspaceChunk label="个人中心" skeleton={{ page: profilePage }}>
              <ProfileCenter
                onOpenMore={isDesktopLayout ? undefined : () => setMoreOpen(true)}
                onOpenMember={() => navigate("member")}
                session={session}
                generation={generation}
                defaultTab={profilePage === "history" ? "charts" : "profiles"}
                onLogin={openAuth}
                onLogout={async () => {
                  const pending = logout();
                  const origin = getSessionGeneration();
                  await pending;
                  if (isSessionCurrent(origin)) setNotice("已退出登录");
                }}
                onOpen={openResult}
                onAskCase={openAiCase}
                onSave={prepareSave}
                activeProfile={activeProfile}
                onSwitchProfile={(p) => {
                  applyProfileToForm(p);
                  void touchProfileLastUsed(p.id);
                  setNotice(`已切换当前排盘主档案为：${p.name}`);
                }}
                onSelectForChart={(p, preferredKind) => {
                  applyProfileToForm(p);
                  void touchProfileLastUsed(p.id);
                  if (preferredKind && modules.some((m) => m.kind === preferredKind)) {
                    autoStartTechnique(preferredKind, undefined, undefined, {
                      profileOverride: p,
                      freshProfile: true,
                    });
                    setNotice(`已载入档案【${p.name}】并立即排盘`);
                    return;
                  }
                  push({ page: "techniques", step: "input" });
                  setNotice(`已载入档案【${p.name}】，点选任意技法即可直接排盘`);
                }}
                onCompareProfiles={(primary, secondary) => {
                  applyProfileToForm(primary);
                  void touchProfileLastUsed(primary.id);
                  void touchProfileLastUsed(secondary.id);
                  setKind("synastry");
                  const nextIdentity = identityForProfile(primary);
                  const synDraft: Record<string, string> = {
                    "option.secondName": secondary.name,
                    "option.secondCityName": secondary.cityName ?? "",
                    "option.secondDate": secondary.date,
                    "option.secondTime": secondary.time,
                    "option.secondZone": secondary.zone,
                    "option.secondLatitude": String(secondary.latitude),
                    "option.secondLongitude": String(secondary.longitude),
                    "option.secondGender": secondary.gender,
                  };
                  setFormDraft(synDraft);
                  saveWorkbenchDraft("synastry", workbenchDraftIdentity(nextIdentity, "profile"), synDraft);
                  push({ page: "chart", step: "input", menu: "relativechart" });
                  setNotice(`已载入双人合盘：${primary.name} × ${secondary.name}`);
                }}
                onAskProfile={(p) => {
                  applyProfileToForm(p);
                  void touchProfileLastUsed(p.id);
                  navigate("ai");
                  setNotice(`已切换至【${p.name}】，可立即发起 AI 问策`);
                }}
                onOpenProfileModal={(entry) => {
                  setProfileEditorEntry(entry);
                  openProfileModal();
                }}
                notice={setNotice}
                busy={false}
                theme={resolvedTheme}
                onThemeChange={setTheme}
              />
            </WorkspaceChunk>
          </div>
        </RetainedPage>
      ))}

      <RetainedPage active={page === "lidian"}>
        <div
          className="xy-lidian-host"
          style={{
            position: "relative",
            zIndex: page === "lidian" ? 3 : 0,
            isolation: "isolate",
            minHeight: "100%",
          }}
        >
          <WorkspaceChunk label="历典" skeleton={{ page: "lidian" }}>
            <LidianRootShell
              activeTab={normalizeLidianTab(lidianSubtab)}
              onSelectTab={(tab) => push({ page: "lidian", step: "input", subtab: tab })}
              onOpenTongshu={() => autoStartTechnique("calendar", "calendar", "tongshu")}
              onOpenXuanshi={() => navigate("xuanshi")}
              onOpenAstrodata={() => navigate("astrodata")}
              onOpenPlanetarium={() => navigate("planetarium")}
              onOpenDianji={() => navigate("dianji")}
              onOpenVerify={() => navigate("verify")}
              onOpenAlmanacDate={(date, hour = 12, view = "huangli") => {
                const hh = String(Math.max(0, Math.min(23, Math.floor(hour)))).padStart(2, "0");
                autoStartTechnique("calendar", "calendar", view, {
                  moment: { date, time: `${hh}:00:00`, zone: activeProfile.zone || "+08:00" },
                });
              }}
              onCastDate={(date, hour = 12) => {
                const hh = String(Math.max(0, Math.min(23, Math.floor(hour)))).padStart(2, "0");
                autoStartTechnique("qimen", "dunjia", undefined, {
                  moment: { date, time: `${hh}:00:00`, zone: activeProfile.zone || "+08:00" },
                });
                setNotice(`已载入 ${date} ${hh}:00 起局推演`);
              }}
              onAskDay={(date, summary) => {
                const cleanSummary = (summary || "").trim();
                navigate("ai");
                dispatchOracleAsk({
                  label: `日课择吉 · ${date}`,
                  prompt: cleanSummary
                    ? `请结合以下 ${date} 日课实算摘要与当前命盘，为我评估当日宜忌、神煞吉凶、吉时与行事建议：\n\n${cleanSummary}`
                    : `请为我分析 ${date} 的日课宜忌、吉凶神煞与出行/行事参考（如已挂载命盘请顺带对照）。`,
                  technique: "huangli",
                  context: cleanSummary || undefined,
                  anchor: {
                    kind: "calendar",
                    menuId: "calendar",
                    subtabId: "huangli",
                    entityType: "technique",
                    entityKey: "huangli",
                    techniqueKey: "huangli",
                    label: `老黄历日课 · ${date}`,
                    highlightText: date,
                  },
                  subjectSnapshot: {
                    kind: "calendar",
                    recordType: "case",
                    date,
                    zone: activeProfile.zone || "+08:00",
                    place: activeProfile.cityName,
                    latitude: activeProfile.latitude,
                    longitude: activeProfile.longitude,
                    subjectName: `${date} 日课`,
                  },
                });
                setNotice(`已携 ${date} 日课上下文进入灵枢问策`);
              }}
            />
          </WorkspaceChunk>
        </div>
      </RetainedPage>
    </>
  );
}
