import { Button } from "@/components/ui/button";
import { Icon } from "../../design/icons";

export function ObservatoryDomeEmptyState({ onOpenPlanetarium }: { onOpenPlanetarium: () => void }) {
  return (
    <div className="xy-obs-empty-state">
      <div className="xy-obs-empty-card">
        <span className="xy-obs-empty-icon" aria-hidden="true">
          <Icon name="planetariumDome" size={26} />
        </span>
        <h3>3D 实时天文馆</h3>
        <p>基于当前命盘经纬坐标渲染真实星官与黄赤道天球。</p>
        <Button type="button" variant="default" size="sm" onClick={onOpenPlanetarium}>
          进入独立 3D 天文馆 ↗
        </Button>
      </div>
    </div>
  );
}

export function ObservatoryChartEmptyState({
  onSelectTechnique,
}: {
  onSelectTechnique: (kind: string, menu?: string, subtab?: string) => void;
}) {
  return (
    <div className="xy-obs-empty-state">
      <div className="xy-obs-empty-card">
        <span className="xy-obs-empty-icon" aria-hidden="true">
          <Icon name="technique" size={26} />
        </span>
        <h3>暂未生成实时盘面</h3>
        <p>向左侧灵枢发出任一提问，或任选下方术数，即可在此实时显影真盘。</p>
        <div className="xy-obs-empty-actions">
          <Button type="button" variant="default" size="sm" onClick={() => onSelectTechnique("bazi", "bazi")}>
            八字排盘
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onSelectTechnique("ziwei", "ziwei")}>
            紫微斗数
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onSelectTechnique("astrology", "astrochart")}>
            西洋占星
          </Button>
        </div>
      </div>
    </div>
  );
}
