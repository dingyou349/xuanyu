import { OPEN_SOURCE_CREDITS, OPEN_SOURCE_META } from "../../../../shared/legal/openSourceNotices";

export function ProfileAttribution() {
  return (
    <section className="xy-about" aria-labelledby="xy-attribution-title">
      <h2 id="xy-attribution-title">开源项目引用与致谢：星阙 (XingQue)</h2>
      <p>
        玄语深度借鉴、引用并移植了「星阙 (XingQue)」开源项目所奠定的核心技术底座，包含
        100% 离线脱机的中国玄学史 (7,921 条重大史实与 27,196 条历代天象)、名人星盘数据库 (59,199
        份权威案例) 以及高精度天文星历与华夏术数排盘算力模型。在此向星阙开创者（郑大哥、荀爽-Herakleios）、
        Windows 改良维护者（Horace-Maxwell）及算法贡献者（kentang2017）致以诚挚敬意！
      </p>
      <p className="text-xs text-xy-text-muted">
        本项目以 <strong>{OPEN_SOURCE_META.projectLicense}</strong> 发布，完整收录 {OPEN_SOURCE_CREDITS.length} 项上游术数算法、天文历算、数学库、UI 组件与开源字体声明（可在顶栏「关于」弹窗或仓库 OPEN_SOURCE_NOTICES.md 查阅完整原文）。
      </p>
      <div className="xy-hero-actions">
        <a
          className="xy-btn xy-btn-secondary xy-btn-sm"
          href={OPEN_SOURCE_META.xingqueRepoUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          访问开源项目 GitHub 仓库 ({OPEN_SOURCE_META.xingqueRepoLabel}) ↗
        </a>
        <a
          className="xy-btn xy-btn-ghost xy-btn-sm"
          href={OPEN_SOURCE_META.xingqueLegalUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          查看完整隐私与服务条款 ↗
        </a>
      </div>
      <p className="mt-3 text-xs text-xy-text-secondary">
        <strong>免责与隐私规范</strong>：所有推演仅供传统文化研学与娱乐交流；个人档案数据默认 100%
        存储于本地设备，零追踪、零埋点、无第三方广告。{OPEN_SOURCE_META.repositoryPositioningZh}
      </p>
    </section>
  );
}
