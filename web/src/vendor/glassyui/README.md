# Glassy UI engine

These files are copied from [Glassy UI](https://github.com/alexburlis/glassyui) at
commit `6328bf72d8678eda7fd307271f109cdf5c0b2b1b`. They are distributed under
the MIT license in this directory; the engine also retains its embedded shadcn
license notice. The upstream files are kept unchanged. `LICENSE-shadcn` reproduces
that notice, and both license texts are included in the app’s About dialog.

The application adapter lives in `components/ui/glassyui` and the themed
material in `styles/v2/glassyui.css`. Existing Base UI controls retain their
semantics and portals. A shared budget limits the number of active measured
filters; other surfaces use the CSS material. Measured SVG backdrop refraction
is used in supported Chromium browsers and falls back to CSS elsewhere. System
contrast and reduced-transparency preferences turn the measured effect off.
