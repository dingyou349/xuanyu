import type { LiurenPanels } from "../../platform/liureng/panels";
import { plainWangShuaiHint } from "./liurenPlainCopy";
import type { LiurenShenShaData } from "./liurenTypes";
import { DeckSection } from "./LiuRenDeckPrimitives";

export function ShenShaProView({
  panels,
  selectedBranch,
  onSelectBranch,
}: {
  panels: LiurenPanels;
  selectedBranch: string;
  onSelectBranch: (branch: string) => void;
}) {
  const s = panels.shensha as LiurenShenShaData;
  return (
    <>
      {s.jianchuan && (
        <DeckSection
          title={`课体结构 · ${s.jianchuan.name}`}
          badge={`${s.jianchuan.kind}${s.jianchuan.wuxing ? `·${s.jianchuan.wuxing}` : ""}${s.jianchuan.dir ? `·${s.jianchuan.dir}间` : ""}`}
        >
          <p className="liuren-body-text">{s.jianchuan.text}</p>
        </DeckSection>
      )}

      {s.wangShuai.length > 0 && (
        <DeckSection title="三传旺衰" badge="以月令">
          <div className="liuren-ws-grid">
            {s.wangShuai.map((w) => (
              <button
                key={w.pos}
                type="button"
                className={`liuren-ws-tile${selectedBranch === w.zhi ? " is-selected" : ""}`}
                onClick={() => onSelectBranch(w.zhi)}
              >
                <span className="liuren-ws-pos">{`${w.pos} · ${w.zhi}${w.wx}`}</span>
                <strong className={`liuren-ws-val is-ws-${w.ws}`}>{w.ws}</strong>
                <span className="liuren-ws-hint">{plainWangShuaiHint(w.ws)}</span>
              </button>
            ))}
          </div>
          <p className="liuren-hint-text">旺相=得令、休囚死=失令；点击可反亮盘面对应天盘。</p>
        </DeckSection>
      )}

      {s.kongZhenJia.length > 0 && (
        <DeckSection
          title="空亡真假与落空"
          badge={`旬空 ${s.kongZhenJia.map((k) => k.zhi).join("")}`}
        >
          <div className="liuren-stack-sm">
            {s.kongZhenJia.map((k) => (
              <div key={k.zhi} className="liuren-line-item">
                <button
                  type="button"
                  className={`liuren-branch-link${k.kind === "真空" ? " is-danger" : " is-safe"}`}
                  onClick={() => onSelectBranch(k.zhi)}
                >
                  {`${k.zhi}${k.wx} · ${k.kind}`}
                </button>
                <span className="liuren-hint-inline">{`（${k.ws}${k.inSanChuan ? "·入传" : ""}）`}</span>
                <span className="liuren-body-inline">{k.basis}</span>
              </div>
            ))}
          </div>
          {s.kongLoc.hits.length > 0 && (
            <div className="liuren-divider-block">
              <div className="liuren-mini-heading">落空之处（六处）</div>
              {s.kongLoc.hits.map((h) => (
                <div key={h.pos} className="liuren-line-item">
                  <button
                    type="button"
                    className="liuren-branch-link is-danger"
                    onClick={() => onSelectBranch(h.branch)}
                  >
                    {`${h.pos}${h.branch}空`}
                  </button>
                  <span className="liuren-body-inline">{h.note}</span>
                </div>
              ))}
            </div>
          )}
          {s.kongLoc.xianKong.length > 0 && (
            <p className="liuren-hint-text">
              {`陷空：${s.kongLoc.xianKong.map((x) => `${x.god}（临地盘${x.seat}）`).join("、")} 落于空地、虚而不实。`}
            </p>
          )}
          {s.kongLoc.allSanChuanKong && (
            <p className="liuren-warn-text">三传全空——守干上旺禄、勿轻动。</p>
          )}
        </DeckSection>
      )}

      {s.dun.length > 0 && (
        <DeckSection title="暗神遁干" badge="藏干特殊">
          <div className="liuren-stack-sm">
            {s.dun.map((d) => (
              <div key={d.pos} className="liuren-dun-row">
                <div className="liuren-dun-head">
                  <button
                    type="button"
                    className="liuren-branch-link"
                    onClick={() => onSelectBranch(d.branch)}
                  >
                    {`${d.pos}${d.branch}`}
                  </button>
                  {d.gan && (
                    <span className="liuren-hint-inline">{`遁${d.gan}${d.liuqin ? `·${d.liuqin}` : ""}`}</span>
                  )}
                  {d.flags.map((f) => (
                    <span key={f} className={`liuren-flag-pill${f === "遁鬼" ? " is-danger" : ""}`}>
                      {f}
                    </span>
                  ))}
                </div>
                <p className="liuren-body-text">{d.note}</p>
              </div>
            ))}
          </div>
          <p className="liuren-hint-text">遁干藏支下不显：遁鬼防隐险、遁甲主端绪、遁癸主闭塞、遁丁主动。</p>
        </DeckSection>
      )}

      {s.nianMing.length > 0 && (
        <DeckSection title="年命上神" badge="行年 · 本命">
          <div className="liuren-stack-sm">
            {s.nianMing.map((n) => (
              <div key={n.label} className="liuren-line-item">
                <button
                  type="button"
                  className={`liuren-branch-link${n.isKong ? " is-danger" : ""}`}
                  onClick={() => onSelectBranch(n.branch)}
                >
                  {`${n.label}${n.branch}`}
                </button>
                <span className="liuren-body-inline">{n.note}</span>
              </div>
            ))}
          </div>
        </DeckSection>
      )}

      {s.guiSpecials.length > 0 && (
        <DeckSection title="贵神特殊态" badge="留意">
          <div className="liuren-stack-sm">
            {s.guiSpecials.map((g) => (
              <div key={g.type} className="liuren-line-item">
                <strong className="liuren-warn-inline">{g.type}</strong>
                <span className="liuren-body-inline">{g.note}</span>
              </div>
            ))}
          </div>
        </DeckSection>
      )}

      {s.list.length > 0 && (
        <DeckSection title="常用神煞" badge="按日干支 · 点支定位">
          <div className="liuren-god-grid">
            {s.list.map((item) => (
              <button
                key={item.name}
                type="button"
                title={`${item.brief}（起例所临：${item.branch}）`}
                className={`liuren-god-tile${item.inCourse ? " is-in-course" : ""}${selectedBranch === item.branch ? " is-selected" : ""}`}
                onClick={() => item.branch && onSelectBranch(item.branch)}
              >
                <span className="liuren-god-name">{item.name}</span>
                <strong className="liuren-god-branch">{item.branch}</strong>
              </button>
            ))}
          </div>
          <p className="liuren-hint-text">描边高亮＝该神煞已入四课三传；点击任意神煞可在式盘上定位对应地支。</p>
        </DeckSection>
      )}

      {(s.yearList.length > 0 || s.monthList.length > 0) && (
        <DeckSection title="年月神煞" badge="按年支 · 月建">
          <div className="liuren-god-grid">
            {s.yearList.concat(s.monthList).map((item, i) => (
              <button
                key={`${item.name}_${i}`}
                type="button"
                title={`${item.brief}（起临：${item.branch}）`}
                className={`liuren-god-tile${item.inCourse ? " is-in-course" : ""}${selectedBranch === item.branch ? " is-selected" : ""}`}
                onClick={() => item.branch && onSelectBranch(item.branch)}
              >
                <span className="liuren-god-name">{item.name}</span>
                <strong className="liuren-god-branch">{item.branch}</strong>
              </button>
            ))}
          </div>
          <p className="liuren-hint-text">年神＝四利三元/太岁序；月神＝以月建起。</p>
        </DeckSection>
      )}
    </>
  );
}
