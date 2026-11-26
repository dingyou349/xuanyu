# Optional Liquid Glass adapter

This decorative renderer is connected to the home Hero and the technique input
form through `GlassLens`.
`AppShell` marks the actual shell background and applies the same bundled,
centered-cover theme image used by the shader. The shader samples that image; it
does not capture or refract DOM content. The Hero keeps its controls in the DOM
above the noninteractive lens and retain CSS surfaces when WebGL is unavailable.
These are representative surfaces, not a full-application WebGL rollout.

## Interface

- Import `mountGlassLens(holder)` from `mount-glass-lens.ts` after placing a
  dedicated, noninteractive `span` inside the surface. The function returns an
  idempotent cleanup function; call it on unmount, then remove the span.
- The host supplies positioning and its ordinary CSS fallback. The parent should
  establish a positioned stacking context. Place the holder absolutely over the
  parent, clip it to the border radius, keep it behind controls, and ensure
  `[hidden]` really means `display: none`. The adapter sets `aria-hidden` and
  `pointer-events: none`; it never wraps or replaces the controls.
- `glassBackgrounds` exposes the exact bundled image URLs, and
  `glassBackgroundFor(document.documentElement)` chooses ink, paper/xuan, or
  paper/snow from the existing theme attributes. The host must show the same
  image with centered `cover` geometry. The renderer defaults to a viewport
  anchor. If a non-viewport background layer owns those coordinates, add
  `data-liquid-glass-background` to that layer; use a single such layer.
  Recheck alignment and stacking for any additional host page before rollout.
- An optional second argument accepts a `LiquidGlassContextManager` for tests or
  a deliberately shared pool. In normal browser use the singleton uses at most
  three glass leases, or two on a narrow/low-memory device. This is a budget for
  glass only; existing chart and 3D contexts are not counted.
- Focused surfaces are protected and prioritized over pointer-active surfaces;
  lower-priority surfaces fall back when no lease is available. Hidden documents,
  offscreen surfaces, reduced-motion, reduced-transparency, increased contrast,
  forced colors, lost contexts, load errors, or unavailable WebGL use the host's
  normal CSS appearance. A lost context is retried at most once after restoration.
  Static images redraw only for invalidation events, with no permanent frame loop.
- The three SVGs are same-origin Vite assets. When the adapter is included in a
  production build, the existing service-worker generation includes their emitted
  asset paths in its shell cache. Offline use still requires the shell to have
  been cached by a previous successful install; an unused adapter is tree-shaken.

The upstream source, original hashes, MIT license, and local modifications are
recorded in `../../../vendor/liquid-glass-oss/README.md`. Both connected hosts
use the shared context budget. Full-application WebGL pressure and interactions
in other host pages remain integration checks.
