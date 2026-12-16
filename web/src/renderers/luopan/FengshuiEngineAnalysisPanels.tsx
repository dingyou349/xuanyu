import { Button as ShadcnButton } from "@/components/ui/button";
import type { ReactNode } from "react";
import { BAGUA_METHODS, BAGUA_TIPS, FILTERS, TAG_LABEL, TIPS } from "./fengshuiEngineConstants";
import {
  naqiPrerequisite,
  type FengshuiEngineInstance,
  type FengshuiEngineVm,
  type NaqiPrerequisite,
} from "./fengshuiEngineTypes";

export function NaqiMissingCard({ prereq }: { prereq: NaqiPrerequisite }) {
  return (
    <div role="status" className="xuanyu-fs-naqi-missing" aria-label="纳气判定暂无数据">
      <strong>暂无数据：需要先完成纳气盘或门向设置</strong>
      <div>
        尚缺：{prereq.missing.length ? prereq.missing.join("、") : "—"}。
      </div>
      <div className="xuanyu-fs-naqi-missing-note">
        输入未齐前不显示吉凶评分与通用判词；请上传户型图 → 框选房屋 → 设置单元门真北角度与入户门方向 → 放置标记。
      </div>
    </div>
  );
}

export function NaqiJudgePanel({
  engine,
  vm,
  onStageAction,
  renderScoreRing,
}: {
  engine: FengshuiEngineInstance | null;
  vm: FengshuiEngineVm | null;
  onStageAction?: () => void;
  renderScoreRing: (score: number, grade: string) => ReactNode;
}) {
  const prereq = naqiPrerequisite(vm);
  const na = prereq.na;
  if (!na) {
    return (
      <div role="status" className="xuanyu-fs-naqi-missing">
        暂无数据：需要先完成纳气盘或门向设置（当前尚未建立判定模型）。
      </div>
    );
  }
  const filter = vm?.currentFilter ?? "all";
  const markers = na.markers || [];
  const filtered = markers.filter((m) => {
    if (filter === "all") return true;
    if (filter === "unknown") return !m.sector;
    if (filter === "ok") return Boolean(m.ok);
    if (filter === "wind-bad") return m.category === "wind" && Boolean(m.sector) && !m.ok;
    if (filter === "water-bad") return m.category === "water" && Boolean(m.sector) && !m.ok;
    return true;
  });

  return (
    <div aria-label="纳气盘判定">
      {prereq.ready ? (
        <div className="flex flex-wrap items-center gap-2.5">
          {renderScoreRing(na.score, na.grade)}
          {na.dragonTiger ? (
            <div className="min-w-[200px] flex-1">
              <strong>龙虎灶台 · {na.dragonTiger.pattern}</strong>
              <div className="text-xs">{na.dragonTiger.text}</div>
            </div>
          ) : (
            <div className="min-w-[200px] flex-1">
              <strong>{na.dragonTigerHint ? "龙虎灶台" : "综合判定"}</strong>
              <div className="text-xs">{na.dragonTigerHint || vm?.summary || "已按当前标记实算。"}</div>
            </div>
          )}
        </div>
      ) : (
        <NaqiMissingCard prereq={prereq} />
      )}
      <div className="my-2 flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <ShadcnButton
            variant={filter === f.key ? "seal" : "pill"}
            size="compact"
            type="button"
            className="pd-btn"
            key={f.key}
            aria-pressed={filter === f.key}
            onClick={() => engine?.setFilter(f.key)}
          >
            {f.label}
          </ShadcnButton>
        ))}
      </div>
      <div aria-label="标记判定列表">
        {markers.length === 0 ? (
          <div className="text-[13px] text-[var(--xy-text-secondary)]">暂无标记，请先放置。</div>
        ) : filtered.length === 0 ? (
          <div className="text-[13px] text-[var(--xy-text-secondary)]">当前筛选无结果</div>
        ) : (
          filtered.map((m) => (
            <div key={m.id} className="border-t border-[var(--xy-border)] py-1">
              <ShadcnButton
                variant="ghost"
                size="compact"
                type="button"
                className="fengshui-marker-select h-auto p-0 text-left"
                aria-label={`选择标记 ${m.label}（${m.id}）`}
                aria-pressed={vm?.selectedMarkerId === m.id}
                onClick={() => engine?.selectMarker(m.id)}
              >
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: m.color }} />
                <span>{m.label}{m.kitchen ? "（厨房·龙虎）" : ""}</span>
                <span className="text-xs text-[var(--xy-text-secondary)]">
                  {m.sector
                    ? `${m.sector.name} · ${m.actual === "wind" ? "气位" : "水位"}`
                    : (m.center ? "中宫 · 盘心不计" : "未定位")}
                </span>
                <span className="text-xs">
                  {m.center ? "不计" : m.category === "neutral" ? "观察" : m.kitchen ? "厨房" : m.ok ? "合适" : "冲突"}
                </span>
              </ShadcnButton>
              {m.harm ? <div className="text-xs text-[var(--xy-danger)]">危害：{m.harm.affect}</div> : null}
              <div className="flex flex-wrap gap-1">
                {m.type === "stove" ? (
                  <ShadcnButton
                    variant="outline"
                    size="xs"
                    type="button"
                    className="pd-btn"
                    onClick={() => {
                      engine?.startStoveFacing(m.id);
                      onStageAction?.();
                    }}
                  >
                    画灶口朝向{m.facingAngle != null ? " ✓" : ""}
                  </ShadcnButton>
                ) : null}
                {["bed", "desk", "sofa"].includes(m.type) ? (
                  <ShadcnButton
                    variant="outline"
                    size="xs"
                    type="button"
                    className="pd-btn"
                    onClick={() => {
                      engine?.setDiskCenterMode("marker");
                      engine?.selectMarker(m.id);
                    }}
                  >
                    以此为盘心
                  </ShadcnButton>
                ) : null}
                <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => engine?.deleteMarker(m.id)}>
                  删除
                </ShadcnButton>
              </div>
            </div>
          ))
        )}
      </div>
      {na.houseHarms && na.houseHarms.length ? (
        <div className="mt-2">
          <strong>破局危害</strong>
          {na.houseHarms.map((h, i) => (
            <div key={`hh${i}`} className="text-xs text-[var(--xy-danger)]">{h.label}：{h.affect}</div>
          ))}
        </div>
      ) : null}
      {na.probe ? (
        <div className="mt-2" aria-label="移动盘">
          <strong>移动盘 · {na.probe.centerLabel}为太极</strong>
          {na.probe.items.map((it, i) => (
            <div key={i} className="text-xs">
              {it.label} 在 {it.sectorName}{it.windOrWater ? (it.windOrWater === "wind" ? " · 气位" : " · 水位") : ""}
            </div>
          ))}
        </div>
      ) : null}
      {na.remedies && na.remedies.length ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-[13px]">缓解建议</summary>
          <ul className="text-xs">
            {na.remedies.flatMap((r) => r.items).map((t, i) => <li key={i}>{t}</li>)}
          </ul>
        </details>
      ) : null}
      <details className="mt-2">
        <summary className="cursor-pointer text-[13px]">使用要点</summary>
        <ul className="text-xs">{TIPS.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </details>
    </div>
  );
}

export function BaguaPanel({ engine, vm }: { engine: FengshuiEngineInstance | null; vm: FengshuiEngineVm | null }) {
  const bg = vm?.bagua || { members: [], features: [] };
  const members = bg.members || [];
  const features = bg.features || [];
  const hasAny = members.length > 0 || features.length > 0;
  const tips = (
    <details className="mb-1.5">
      <summary className="cursor-pointer text-[13px]">怎么用（傻瓜式三步）</summary>
      <ul className="text-xs">{BAGUA_TIPS.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </details>
  );
  if (!hasAny) {
    return (
      <div>
        {tips}
        <div className="text-[13px] text-[var(--xy-text-secondary)]">上传户型图 → 设正北 → 点左栏角色/格局并在图上标注</div>
      </div>
    );
  }
  return (
    <div aria-label="八卦阳宅卦象">
      {tips}
      {members.length ? <div className="font-semibold">成員卦象</div> : null}
      {members.map((m) => {
        if (!m.roomGua || !m.hex) {
          return (
            <div key={m.id} className="border-t border-[var(--xy-border)] py-1">
              <ShadcnButton
                variant="ghost"
                size="compact"
                type="button"
                className="h-auto p-0"
                aria-label={`选择标记 ${m.role}（${m.id}）`}
                aria-pressed={vm?.selectedMarkerId === m.id}
                onClick={() => engine?.selectMarker(m.id)}
              >
                <strong>{m.role}</strong>
              </ShadcnButton>
              （{m.benmingGua}）<span className="text-xs text-[var(--xy-text-secondary)]"> 待定位</span>
              <div className="text-xs">该标记未落在盘内，请拖动到房间位置。</div>
              <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => engine?.deleteMarker(m.id)}>删除</ShadcnButton>
            </div>
          );
        }
        const t = m.text || {};
        const tag = m.meta?.tag || "neutral";
        return (
          <div key={m.id} className="border-t border-[var(--xy-border)] py-1">
            <div>
              <ShadcnButton
                variant="ghost"
                size="compact"
                type="button"
                className="h-auto p-0"
                aria-label={`选择标记 ${m.role}（${m.id}）`}
                aria-pressed={vm?.selectedMarkerId === m.id}
                onClick={() => engine?.selectMarker(m.id)}
              >
                <strong>{m.role}</strong>
              </ShadcnButton>
              {" · 居"}{m.roomDir}{" · "}{m.hex.name}
              <span className="ml-1.5 text-xs">{TAG_LABEL[tag] || tag}</span>
            </div>
            <div className="text-xs">名（形）{m.benmingGua}（{m.role}） ／ 位（神）{m.roomGua}（{m.roomDir}）</div>
            <div className="flex flex-wrap gap-2 text-xs">
              {m.timing ? <span>应期 {m.timing.window}</span> : null}
              {m.rankShift && m.rankShift.dir !== "平" ? <span>{m.rankShift.dir} {m.rankShift.years} 年</span> : null}
              {m.shenxing && m.shenxing.same ? <span>名位相同·家和</span> : null}
            </div>
            {t.xiang ? <div className="text-xs"><b>象意</b>{t.xiang}</div> : null}
            {t.marriage ? <div className="text-xs"><b>婚姻</b>{t.marriage}</div> : null}
            {t.career ? <div className="text-xs"><b>事业</b>{t.career}</div> : null}
            {t.health ? <div className="text-xs"><b>健康</b>{t.health}</div> : null}
            {t.advice ? <div className="text-xs"><b>改运</b>{t.advice}</div> : null}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--xy-text-secondary)]">{t.footer || "需合命盘综合参看。"}</span>
              <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => engine?.deleteMarker(m.id)}>删除</ShadcnButton>
            </div>
          </div>
        );
      })}
      {features.length ? <div className="mt-1.5 font-semibold">四类象格局</div> : null}
      {features.map((f) => (
        <div key={f.id} className="border-t border-[var(--xy-border)] py-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: f.color }} />
            <ShadcnButton
              variant="ghost"
              size="compact"
              type="button"
              className="h-auto p-0"
              aria-label={`选择标记 ${f.label}（${f.id}）`}
              aria-pressed={vm?.selectedMarkerId === f.id}
              onClick={() => engine?.selectMarker(f.id)}
            >
              {f.label}
            </ShadcnButton>
            <span className="text-xs text-[var(--xy-text-secondary)]">{f.gua ? `${f.roomDir}（${f.gua}）· ${f.family}` : "未定位"}</span>
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => engine?.deleteMarker(f.id)}>删除</ShadcnButton>
          </div>
          <div className="text-xs">{f.judge ? f.judge.text : "该标记未落在盘内，请拖动到对应位置。"}</div>
        </div>
      ))}
      <details className="mt-1.5">
        <summary className="cursor-pointer text-[13px]">判定方法与特例（传统八卦阳宅法）</summary>
        <ul className="text-xs">{BAGUA_METHODS.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </details>
    </div>
  );
}
