# Session Handoff: Stale preset removal and sync (2026-12-14)

- **Last Active Platform:** Claude project thread
- **Active Branch / State:** `claude/project-thread-rhvaig`, merged with `main`. Slice 33.481 fixes issues #481 and #482 in one PR. Stage 33 (33.1-33.9) and the docs refresh (33.485) are on main.
- **What changed:** `syncSystemPresets` (`src/main.ts`) now uses one fetch path, `fetchRemotePresetsResult` in `src/presets/remotePresets.ts`. A successful answer is the full truth: cached presets missing from it are removed in the same visit, and the cache is saved even when the list is empty. A failed fetch leaves cache and session untouched. The duplicate apply and save in the startup `.then()` is gone.
- **Verification Status:** typecheck passed; 1,864 tests in 82 files passed. No lint script exists.
- **Open audit issues:** #483 admin PATCH id rewrite and silent 204, #484 JWKS refetch amplification, #486 523 kB Studio chunk.
