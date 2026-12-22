import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table } from "@/components/ui/table";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import {
  createAppColumnHelper,
  flexRender,
  useAppTable,
  type SortingState,
} from "../../components/shared/dataTable/xuanyuTableHook";
import type { UserProfile } from "../../profile/profileManager";
import { ProfilePinButton, ProfileToolButtons, type ProfileAstroPreviewResult } from "./ProfileBirthCardGrid";

const columnHelper = createAppColumnHelper<UserProfile>();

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
  const [sorting, setSorting] = useState<SortingState>([]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: "select",
          header: "选",
          cell: (info) => {
            const profile = info.row.original;
            const isSelected = selectedIds.includes(profile.id);
            return (
              <Checkbox
                className="xy-aw-checkbox"
                checked={isSelected}
                onCheckedChange={() => onToggleSelect(profile.id)}
                aria-label={`选择档案 ${profile.name}`}
              />
            );
          },
        }),
        columnHelper.accessor("name", {
          id: "name",
          header: "姓名 / 分类",
          cell: (info) => {
            const profile = info.row.original;
            const isActive = profile.id === activeId;
            return (
              <div className="xy-aw-table-name-cell">
                {onTogglePin && <ProfilePinButton profile={profile} small onToggle={onTogglePin} />}
                <strong>{profile.name}</strong>
                <span className="xy-aw-badge-muted">{profile.gender === "female" ? "坤" : "乾"}</span>
                {profile.category && <span className="xy-aw-badge-muted">{profile.category}</span>}
                {isActive && <span className="xy-aw-badge-active">主盘</span>}
              </div>
            );
          },
        }),
        columnHelper.accessor((row) => `${row.date} ${row.time}`, {
          id: "birth",
          header: "出生时刻与地点",
          cell: (info) => {
            const profile = info.row.original;
            return (
              <>
                <div>
                  {profile.date} {profile.time.slice(0, 5)}
                </div>
                <div className="text-xs text-xy-text-muted">{profile.cityName || "未命名地点"}</div>
              </>
            );
          },
        }),
        columnHelper.display({
          id: "preview",
          header: "四柱 / 星座",
          cell: (info) => {
            const preview = previewMap.get(info.row.original.id);
            if (!preview) return "—";
            return (
              <div>
                <div className="xy-aw-bazi-pillars">{preview.baziLine}</div>
                <div className="text-xs text-xy-text-muted">
                  {preview.zodiac} · {preview.lunarText}
                </div>
              </div>
            );
          },
        }),
        columnHelper.display({
          id: "actions",
          header: "操作",
          cell: (info) => {
            const profile = info.row.original;
            return (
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
            );
          },
        }),
      ]),
    [
      activeId,
      onAskProfile,
      onDuplicate,
      onEdit,
      onRequestDelete,
      onTogglePin,
      onToggleSelect,
      onUseForChart,
      previewMap,
      selectedIds,
      totalCount,
    ],
  );

  const table = useAppTable({
    data: profiles,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getRowId: (row) => row.id,
  });

  return (
    <Table density="compact" containerProps={{ className: "xy-aw-table-wrap" }} className="xy-aw-table">
      <thead>
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => {
              const colId = header.column.id;
              const canSort = header.column.getCanSort();
              const sorted = header.column.getIsSorted();
              return (
                <th
                  key={header.id}
                  scope="col"
                  className={colId === "select" ? "w-9" : colId === "actions" ? "text-right" : undefined}
                  aria-sort={
                    sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined
                  }
                >
                  {canSort ? (
                    <ShadcnButton
                      unstyled
                      type="button"
                      className="inline-flex items-center gap-1 font-inherit text-inherit"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      {sorted === "asc" ? (
                        <ArrowUp className="size-3" aria-hidden="true" />
                      ) : sorted === "desc" ? (
                        <ArrowDown className="size-3" aria-hidden="true" />
                      ) : null}
                    </ShadcnButton>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {table.getRowModel().rows.map((tableRow) => {
          const isActive = tableRow.original.id === activeId;
          return (
            <tr key={tableRow.id} className={isActive ? "is-active" : ""}>
              {tableRow.getVisibleCells().map((cell) => (
                <td key={cell.id} className={cell.column.id === "birth" ? "xy-telemetry-num" : undefined}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
