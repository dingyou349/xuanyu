import React from 'react';
import { StudioInspectorCard } from '../../components/workbench/StudioInspectorCard';
import type { VedicInspectorData, VedicViewMode } from './vedicPlainGuide';

export interface VedicInspectorCardProps {
  data: VedicInspectorData;
  mode: VedicViewMode;
  onClose: () => void;
  onSelectPlanet?: (planetId: string) => void;
  onAskAi?: (prompt: string) => void;
}

export const VedicInspectorCard: React.FC<VedicInspectorCardProps> = ({
  data,
  mode,
  onClose,
  onSelectPlanet,
  onAskAi,
}) => {
  if (data.kind === 'planet') {
    return (
      <StudioInspectorCard
        as="article"
        className="vedic-inspector-card is-planet"
        testId="vedic-inspector-card"
        leading={<span className="vedic-inspector-dot" style={{ background: data.color }} aria-hidden="true" />}
        title={data.cnName}
        subtitle={`${data.abbr} · ${data.sanskrit}`}
        onClose={onClose}
        closeLabel="关闭印占精判卡"
        customBadges={
          <>
            <span className={`vedic-pill is-tone-${data.natureTone}`}>{data.nature}</span>
            {data.dignityLabel && (
              <span className={`vedic-pill is-dignity-${data.dignityTone || 'neutral'}`}>
                {data.dignityLabel}
              </span>
            )}
            {data.karakaText && <span className="vedic-pill is-karaka">{data.karakaText}</span>}
            {data.flags.map((flag) => (
              <span key={flag} className="vedic-pill is-flag">{flag}</span>
            ))}
          </>
        }
        metrics={[
          { key: 'sign', label: '落座与度数', value: `${data.signName} ${data.degree}` },
          {
            key: 'house',
            label: '所在宫位',
            value: data.house ? `第 ${data.house} 宫 · ${data.houseTitle}` : '暂无数据',
          },
          { key: 'nakshatra', label: '二十七宿', value: data.nakshatraText },
          {
            key: 'strength',
            label: mode === 'pro' ? '恒星黄经 / 六力' : '宿主星',
            value:
              mode === 'pro'
                ? `${data.lonText}${data.shadbalaTotal !== null ? ` · ${data.shadbalaTotal.toFixed(1)} V` : ''}`
                : (data.nakLordCn || '暂无数据'),
          },
        ]}
        askAi={
          onAskAi
            ? {
                label: `AI 深解「${data.cnName}」`,
                onClick: () => onAskAi(data.aiPrompt),
              }
            : undefined
        }
      >
        <div className="vedic-inspector-copy">
          <p className="vedic-inspector-keyword">{data.keyword}</p>
          <p>{data.plain}</p>
          {data.dignityPlain && <p className="vedic-inspector-sub">{data.dignityPlain}</p>}
          {mode === 'pro' && <p className="vedic-inspector-pro-note">研盘要点：{data.proNote}</p>}
        </div>

        <div className="vedic-inspector-aspects">
          <div className="vedic-inspector-section-label">
            相映照见宫位（Drishti · 盘面已高亮）
          </div>
          {data.aspectedHouses.length > 0 ? (
            <div className="vedic-aspect-chips">
              {data.aspectedHouses.map((hit) => (
                <span key={`${hit.house}-${hit.signName}`} className="vedic-aspect-chip">
                  <strong>第 {hit.house} 宫</strong>
                  <span>{hit.houseTitle} · {hit.signName.replace(/座$/, '')}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="vedic-inspector-empty">当前口径下无额外照见宫位或原盘未返回照见列表。</p>
          )}
        </div>
      </StudioInspectorCard>
    );
  }

  // House inspector card
  const savHint =
    data.savBindu === null
      ? null
      : data.savBindu >= 30
        ? '资源丰厚（≥30）'
        : data.savBindu >= 25
          ? '稳健均衡（25–29）'
          : '需借运蓄力（<25）';

  return (
    <StudioInspectorCard
      as="article"
      className="vedic-inspector-card is-house"
      testId="vedic-inspector-card"
      leading={<span className="vedic-house-badge" aria-hidden="true">{data.houseNumber}</span>}
      title={`第 ${data.houseNumber} 宫 · ${data.title}`}
      subtitle={`${data.signName} · ${data.sanskrit}`}
      onClose={onClose}
      closeLabel="关闭印占精判卡"
      customBadges={
        <>
          <span className="vedic-pill is-tone-accent">{data.category}</span>
          <span className="vedic-pill is-tone-neutral">征象星 {data.karaka}</span>
          {savHint && (
            <span className={`vedic-pill ${data.savBindu! >= 30 ? 'is-dignity-strong' : data.savBindu! >= 25 ? 'is-dignity-good' : 'is-dignity-weak'}`}>
              SAV {data.savBindu} 分 · {savHint}
            </span>
          )}
        </>
      }
      metrics={[
        {
          key: 'lord',
          label: '宫主星（Lord）',
          value:
            onSelectPlanet && data.rulerId ? (
              <button type="button" className="vedic-inline-link" onClick={() => onSelectPlanet(data.rulerId)}>
                {data.rulerCn}
                {data.rulerHouse ? `（飞入第 ${data.rulerHouse} 宫）` : ''}
              </button>
            ) : (
              `${data.rulerCn}${data.rulerHouse ? `（飞入第 ${data.rulerHouse} 宫）` : ''}`
            ),
        },
        {
          key: 'strength',
          label: mode === 'pro' ? 'SAV / 宫力 Bhava Bala' : '宫内星曜',
          value:
            mode === 'pro'
              ? `${data.savBindu !== null ? `${data.savBindu} 分` : '暂无数据'}${data.bhavaBala !== null ? ` · ${data.bhavaBala.toFixed(1)} V` : ''}`
              : (data.occupants.length > 0 ? data.occupants.map((o) => o.cnName).join(' · ') : '空宫（看宫主星）'),
        },
      ]}
      askAi={
        onAskAi
          ? {
              label: `AI 深解「第 ${data.houseNumber} 宫${data.title}」`,
              onClick: () => onAskAi(data.aiPrompt),
            }
          : undefined
      }
    >
      <div className="vedic-inspector-copy">
        <p>{data.plain}</p>
        {mode === 'pro' && <p className="vedic-inspector-pro-note">研盘要点：{data.proNote}</p>}
      </div>

      <div className="vedic-inspector-aspects">
        <div className="vedic-inspector-section-label">宫内驻星（点击切至星曜精判）</div>
        {data.occupants.length > 0 ? (
          <div className="vedic-aspect-chips">
            {data.occupants.map((occ) => (
              <button
                key={occ.id}
                type="button"
                className="vedic-aspect-chip is-interactive"
                onClick={() => onSelectPlanet?.(occ.id)}
              >
                <span className="vedic-mini-dot" style={{ background: occ.color }} aria-hidden="true" />
                <strong>{occ.cnName}</strong>
                <span>{occ.degree}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className="vedic-inspector-empty">此宫无驻星，印占空宫不代表缺失，重点看宫主星「{data.rulerCn}」的落宫与状态。</p>
        )}
      </div>
    </StudioInspectorCard>
  );
};
