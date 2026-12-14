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

## A3 Aspect correction toggle (built in slice 5.3)
- Default on. Shapes stay round at non-16:9 sizes.

## B1 Display time vs blend time (shipped)
- Preset JSON gains optional `displaySec` and `blendSec`. Today's defaults apply when absent.

## B2 Hard-cut mode (shipped)
- Beat-triggered switch with a minimum gap, using A1's sensitivity.

## B3 Transition styles (shipped)
- Crossfade, zoom-through, wipe, luma dissolve, chosen per preset. Behind one flag until verified.

## C1 to C4 (shipped)
- C1 per-pixel warp curve. C2 polygon shape schema (up to 4 shapes, 3 to 12 sides). C3 shape renderer. C4 up to 4 extra wave layers.
- Phase C started after A and B were verified. B1 to B3 and C1 to C4 shipped across Stages 18, 19, 26 and 28 (see `.spec/HISTORY.md`).

## Not started
- Textured shapes, up to 1024 shape copies, `.milk` import and shared variables.

## Verify rule
Each slice runs `npm run typecheck && npm test && npm run build`, once after the final edit. Real output goes in the PR description.

Slice ids: 5.1 = A1, 5.2 = A2, 5.3 = A3, 5.4 = B1, 5.5 = B2, 5.6 = B3, 5.7 = C1, 5.8 = C2, 5.9 = C3, 5.10 = C4 (plan names in .spec/PROJECTM_SPEC.md).
