# Component sources

`number-field.tsx` is adapted from the free ReUI Base UI Number Field, retrieved with shadcn CLI from https://reui.io/r/base-nova/number-field.json on2026-11-11. Imports and icons use the existing kit; field dimensions, theme and validation are adapted locally. The source license is https://github.com/keenthemes/reui/blob/main/LICENSE.md.

MIT License

Copyright (c) 2025 Keenthemes Inc

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

`wheel-picker.tsx` adapts the ncdai shadcn registry wrapper from `@ncdai/wheel-picker`. Its interaction engine is the installed MIT package `@ncdai/react-wheel-picker`1.2.3; https://github.com/ncdai/react-wheel-picker. Its bundled package license is retained with the dependency.

The pinned dependency has a reproducible pnpm patch at `patches/@ncdai__react-wheel-picker@1.2.3.patch`, registered in `pnpm-workspace.yaml`. It adds an optional `onScrollStateChange` hook so confirmation waits for committed values, tracks and cancels the initial animation frame, aborts drag listeners on unmount, resets canceled touches/window blur, uses one animation-frame clock, and respects reduced motion. Both ESM/CJS and declarations carry the same change. Revisit these extensions when upgrading the dependency; do not remove the patch without the moving-wheel, interruption and unmount regressions passing.

`responsive-dialog.tsx` uses the existing Base UI primitives and the responsive composition documented by Coss UI: https://coss.com/ui/docs/components/drawer. It does not copy or install the full Coss component set.

The GitHub mark in `auth/OAuthControls.tsx` uses [Primer Octicons `mark-github-16`](https://github.com/primer/octicons/blob/main/icons/mark-github-16.svg) to identify GitHub sign-in.

The Google mark in `auth/google-mark.png` is the [Google sign-in brand asset](https://developers.google.com/identity/branding-guidelines).

The Discord mark in `auth/discord-mark.svg` is the Blurple symbol from the [Discord brand guidelines](https://discord.com/branding).

MIT License

Copyright (c) 2026 GitHub Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
