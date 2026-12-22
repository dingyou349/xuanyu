import { useThemeMode } from "../theme";

/**
 * 官网品牌标志：与 favicon、Web/桌面/移动端应用图标同源。
 *
 * `site/public/favicon.svg`（墨夜）与 `favicon-light.svg`（宣纸）由
 * `scripts/generate-app-icons.mjs` 从 `web/public/icon.svg`、`web/public/icon-light.svg`
 * 两份原稿同步生成。按当前生效主题只渲染单张图标，避免隐藏 `<img>` 造成未加载节点。
 */
export function BrandMark({ className = "", lazy = false }: { className?: string; lazy?: boolean }) {
  const { resolved } = useThemeMode();
  const src = resolved === "paper" ? "/favicon-light.svg" : "/favicon.svg";

  return (
    <span className={`brand-mark ${className}`.trim()} aria-hidden="true">
      <img
        className="brand-mark__tile"
        src={src}
        alt=""
        width={34}
        height={34}
        loading={lazy ? "lazy" : undefined}
        decoding="async"
      />
    </span>
  );
}
