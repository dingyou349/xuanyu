# Liquid Glass OSS core

The three core files originate from [Liquid Glass OSS](https://gitlab.com/ogtirth/liquidglass-oss), commit `b7ea051c791fbdecc49855fbcf6c2c3d760cbb39`, path `liquid-glass-web/src/core`. The MIT license is reproduced in `LICENSE`.

SHA-256 of the downloaded originals, before local changes:

- `LICENSE`: `081AFA9CC089BA6EE4CFB8675271C5A7333ADEA78951CD20EEE71F82DCA3BF0C`
- `LiquidGlassRenderer.ts`: `1761AE27F39D2506679C73A45A7AEF84EA44B1D7EF6482170DFB4CC5505D7272`
- `shaders.ts`: `2568786AF91077C6AFA71BCC8A6DFDFA78A1302AAF7008D92ED2BFFC22FF5E0E`
- `types.ts`: `25C3B3ACD1ADA0D71B71BF2086E0A951B0C93F702595A8C9AEDD969561221990`

`shaders.ts` and `types.ts` are unchanged. The renderer is patched to release partially initialized and completed resources, signal errors and context loss, reject non-local sources, cap backing pixels, and make video drawing explicitly startable/stoppable. Static images are redrawn by the adapter on relevant events. The shader samples the supplied image or video; it does not capture or refract DOM content.
