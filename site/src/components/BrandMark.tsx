/**
 * 官网品牌标志：与 favicon、Web/桌面/移动端应用图标同源。
 *
 * `site/public/favicon.svg`（墨夜）与 `favicon-light.svg`（宣纸）由
 * `scripts/generate-app-icons.mjs` 从 `web/public/icon.svg`、`web/public/icon-light.svg`
 * 两份原稿同步生成，所以这里直接引用站点自身的图标资源：改原稿后重跑脚本，
 * 页头页脚的标志与浏览器标签页图标会自动一起更新，不再另存一份 logo 副本。
 */
export function BrandMark({ className = "", lazy = false }: { className?: string; lazy?: boolean }) {
  return (
    <span className={`brand-mark ${className}`.trim()} aria-hidden="true">
      <img
        className="brand-mark__tile"
        data-scheme="dark"
        src="/favicon.svg"
        alt=""
        width={34}
        height={34}
        loading={lazy ? "lazy" : undefined}
        decoding="async"
      />
      <img
        className="brand-mark__tile"
        data-scheme="light"
        src="/favicon-light.svg"
        alt=""
        width={34}
        height={34}
        loading={lazy ? "lazy" : undefined}
        decoding="async"
      />
    </span>
  );
}
