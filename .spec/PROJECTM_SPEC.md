# projectM-inspired features: contracts (2026-11-05)

Source plan: `/mnt/project-files/plans/projectm-ideas-implementation.md` (approved by Charlie, 2026-11-05). All of A1 to C4 has shipped (2026-12-14 check). Not started: textured shapes, up to 1024 shape copies, `.milk` import and shared variables.

## A1 Beat sensitivity
- One global value `beatSensitivity` in 0..1. Default 0.5, which reproduces today's trigger ratio of 1.3 exactly.
- Mapping (piecewise linear, monotonic): 0 gives ratio 2.0 (least sensitive), 0.5 gives 1.3, 1 gives 1.05 (most sensitive).
- Lives in `src/audio/onset.ts` as a module-level store (`setBeatSensitivity`, `getBeatSensitivity`). Detectors read it on each `step()`, so a slider change applies live without rebuilding the frame builder. An explicit `triggerRatio` option still wins, so existing tests are unchanged.
- The slider lives in `src/ui/controls.ts`, created in code inside `#controls`. It is in memory only (persistence is A2's job).

## A2 Render quality (built in slice 5.2)
- Feedback buffer scale 100 / 75 / 50 percent (`RENDER_SCALES` in `src/gl/size.ts`), saved in localStorage under `mv.renderScale`.
- `scaledBufferSize()` in `src/gl/size.ts` sizes the buffer. `src/render/scene.ts` reads `getRenderScale()` and resizes when the scale changes.
- `src/render/frameBudget.ts` does not read the scale. It is a ring buffer of frame times checked against the 16.7 ms budget.

## Status (checked 2026-12-14 against main): all of A1 to C4 shipped
Everything below shipped, some under later stage numbers rather than the 5.x ids.
- **A3 Aspect correction (5.3):** `getAspectCorrect` / `setAspectCorrect` in `src/render/compositor.ts`, saved as `mv.aspectCorrect`, default on.
- **B1 Display time vs blend time (Stage 26):** optional `displaySec` and `blendSec` on the preset in `src/presets/format.ts`; `effectiveCycleOptions` in `src/presets/autoCycle.ts` applies `displaySec`.
- **B2 Hard-cut mode (Stage 26):** `hardCut` in the auto-cycle options (beat mode) with a checkbox in `src/ui/controls.ts`. A blend of 0 s snaps the cut.
- **B3 Transition styles:** `TRANSITIONS` in `src/render/compositor.ts` offers crossfade, wipe, dissolve, zoom and morph.
- **C1 Per-pixel warp (Stage 18, 26):** warp field operators in `src/presets/warpOps.ts` (up to 4 per preset), with a radial exponent. Implemented as operators, not a lookup texture.
- **C2 to C4 Shapes and waves (Stages 19, 27, 28):** the shape layer (`src/render/layers/shape.ts`, 3 to 12 sides, copy modes up to 16) and the waveform layer cover the intent. They are layer types, not a separate "up to 4 shapes" list.

## Not built (needs a new decision from Charlie)
- Textured shapes that show the previous frame.
- More than 16 shape copies (MilkDrop allows 1024).
- `.milk` import and shared per-frame variables stay parked.

## Verify rule
Each slice runs `npm run typecheck && npm test && npm run build`, once after the final edit. Real output goes in the PR description.

Slice ids: 5.1 = A1, 5.2 = A2, 5.3 = A3, 5.4 = B1, 5.5 = B2, 5.6 = B3, 5.7 = C1, 5.8 = C2, 5.9 = C3, 5.10 = C4 (plan names in .spec/PROJECTM_SPEC.md).
