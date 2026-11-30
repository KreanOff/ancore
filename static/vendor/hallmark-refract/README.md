# Hallmark Refract

`shader.js` exports the original vertex and fragment shaders from the
[Hallmark Refract demo](https://www.usehallmark.com/themes/refract/).
The pinned source is [Hallmark scene.js at 04977e15f3dfd6ee4b74c887dac3eb52665d6c92](https://github.com/Nutlope/hallmark/blob/04977e15f3dfd6ee4b74c887dac3eb52665d6c92/site/themes/refract/scene.js).

## Authors and licenses

- Copyright © 2026 Hallmark contributors. The Hallmark contributions retain
  the original notice and MIT license in [LICENSE](LICENSE).
- The caustic pattern follows [Tileable Water Caustic by Dave Hoskins](https://www.shadertoy.com/view/MdlXz8),
  based on [Water turbulence by joltz0r](https://glslsandbox.com/e#12595.1).
  The [PortableGL port](https://raw.githubusercontent.com/rswinkle/PortableGL/master/demos/shadertoy.cpp)
  records the license of Hoskins's version. The adapted effect and the still
  frame generated from it are distributed for non-commercial use under
  [CC BY-NC-SA 3.0 Unported](https://creativecommons.org/licenses/by-nc-sa/3.0/).

## Changes for Ancore

The GLSL source is unchanged. Ancore extracts it as an ES module and supplies
the original ground settings, with its OKLCH palette converted to sRGB upfront.
Ancore's separate renderer uses ground mode, applies the app's animation
lifecycle and limits pointer ripples to the exposed water.
