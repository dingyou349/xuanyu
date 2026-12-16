import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table } from "@/components/ui/table";
import type { UserProfile } from "../../profile/profileManager";
import {
  ProfilePinButton,
  ProfileToolButtons,
  type ProfileAstroPreviewResult,
} from "./ProfileBirthCardGrid";

export function ProfileBirthTableView({
  profiles,
  totalCount,
  activeId,
  selectedIds,
  previewMap,
  onToggleSelect,
  onEdit,
  onDuplicate,
  onTogglePin,
  onUseForChart,
  onAskProfile,
  onRequestDelete,
}: {
  profiles: UserProfile[];
  totalCount: number;
  activeId: string;
  selectedIds: string[];
  previewMap: Map<string, ProfileAstroPreviewResult>;
  onToggleSelect: (id: string) => void;
  onEdit: (profile: UserProfile) => void;
  onDuplicate?: (profile: UserProfile) => void;
  onTogglePin?: (profile: UserProfile) => void;
  onUseForChart: (profile: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onRequestDelete: (profile: UserProfile) => void;
}) {
  return (
    <Table density="compact" containerProps={{ className: "xy-aw-table-wrap" }} className="xy-aw-table">
      <thead>
        <tr>
          <th scope="col" className="w-9">
            选
          </th>
          <th scope="col">姓名 / 分类</th>
          <th scope="col">出生时刻与地点</th>
          <th scope="col">四柱 / 星座</th>
          <th scope="col" className="text-right">
            操作
          </th>
        </tr>
      </thead>
      <tbody>
        {profiles.map((profile) => {
          const isActive = profile.id === activeId;
          const isSelected = selectedIds.includes(profile.id);
          const preview = previewMap.get(profile.id);
          return (
            <tr key={profile.id} className={isActive ? "is-active" : ""}>
              <td>
                <Checkbox
                  className="xy-aw-checkbox"
                  checked={isSelected}
                  onCheckedChange={() => onToggleSelect(profile.id)}
                  aria-label={`选择档案 ${profile.name}`}
                />
              </td>
              <td>
                <div className="xy-aw-table-name-cell">
                  {onTogglePin && <ProfilePinButton profile={profile} small onToggle={onTogglePin} />}
                  <strong>{profile.name}</strong>
                  <span className="xy-aw-badge-muted">{profile.gender === "female" ? "坤" : "乾"}</span>
                  {profile.category && <span className="xy-aw-badge-muted">{profile.category}</span>}
                  {isActive && <span className="xy-aw-badge-active">主盘</span>}
                </div>
              </td>
              <td className="xy-telemetry-num">
                <div>
                  {profile.date} {profile.time.slice(0, 5)}
                </div>
                <div className="text-xs text-xy-text-muted">{profile.cityName || "未命名地点"}</div>
              </td>
              <td>
                {preview ? (
                  <div>
                    <div className="xy-aw-bazi-pillars">{preview.baziLine}</div>
                    <div className="text-xs text-xy-text-muted">
                      {preview.zodiac} · {preview.lunarText}
                    </div>
                  </div>
                ) : (
                  "—"
                )}
              </td>
              <td>
                <div className="xy-aw-table-actions">
                  <ShadcnButton variant="outline" size="compact" type="button" onClick={() => onUseForChart(profile)}>
                    排盘
                  </ShadcnButton>
                  {onAskProfile && (
                    <ShadcnButton variant="ghost" size="compact" type="button" onClick={() => onAskProfile(profile)}>
                      问策
                    </ShadcnButton>
                  )}
                  <ProfileToolButtons
                    profile={profile}
                    showDelete={totalCount > 1}
                    className="xy-aw-table-actions"
                    onEdit={onEdit}
                    onDuplicate={onDuplicate}
                    onDelete={onRequestDelete}
                  />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
