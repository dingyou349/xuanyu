const GITHUB_REPO_URL = "https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows";
const GITHUB_LEGAL_URL = `${GITHUB_REPO_URL}/tree/main/docs/legal`;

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
      <div className="xy-hero-actions">
        <a
          className="xy-btn xy-btn-secondary xy-btn-sm"
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          访问开源项目 GitHub 仓库 (Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows) ↗
        </a>
        <a
          className="xy-btn xy-btn-ghost xy-btn-sm"
          href={GITHUB_LEGAL_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          查看官方法律文档 (Docs Legal) ↗
        </a>
      </div>
      <p style={{ marginTop: "var(--xy-space-3)", fontSize: "var(--xy-text-xs)" }}>
        <strong>免责与隐私规范</strong>：所有推演仅供传统文化研学与娱乐交流；个人档案数据默认 100%
        存储于本地设备，零追踪、零埋点、无第三方广告。
      </p>
    </section>
  );
}
