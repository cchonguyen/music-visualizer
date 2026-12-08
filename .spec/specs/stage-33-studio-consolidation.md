# Stage 33 — Compact Studio Consolidation & Quick-Switch Effect Sections

- **Atlas Coordinate:** `540`
- **Status:** Locked Spec (Ready for Tier 3 Goldfish implementation)
- **Slices:** `33.1` (Studio DOM/section architecture, inline Lucide icon toolbars, sticky fold controls, & American English copy), `33.2` (Compact Harness UI CSS density, icon-toolbar layout, & responsive touch targets), `33.3` (Live visual parity fixes)
- **Scope Boundaries:** Studio UI & stylesheets only (`src/studio/studio.ts`, `src/studio/adminControls.ts`, `src/studio/studioView.ts`, `src/studio/controlBuilders.ts`, `src/studio/studio.test.ts`, `src/style.css`, `src/app.css`, `src/ui/style.css`). No changes to WebGL2 rendering, audio analysis, preset schema/format (keep internal storage/schema keys such as `'favourite'` tag values and `directorProfile.useGlobalColour` untouched), `index.html` HUD IDs, or `.harness/design-system/` kit files (`tokens.css`, `bundle.css`).

---

## 1. Goal & Motivation

The Preset Studio currently renders one long vertical Tweakpane stack where infrequent preset management controls (Category, Name, Folders, Tags, Transitions, 10+ full-width text action buttons) sit at the very top, forcing users to scroll past management chrome every time they want to tune a preset's layers, feedback/post look, warp field, or audio reactivity.

Stage 33 consolidates Preset Studio into a compact, task-focused workspace:
1. **Always-Visible Top Anchor (`.studio-preset-anchor`):** Keeps the still-frame preset screenshot preview (`.studio-preset-thumb`) prominent at the top alongside the hierarchical `Preset` `<optgroup>` switcher.
2. **Sticky Quick-Switch Section Bar with Pinned Fold Controls (`.studio-section-bar`):** Instant one-click switching between 4 focused sections (`Layers | Look | React | Preset`) via Harness UI `ui-segmented` with zero Tweakpane rebuilds and persisted selection (`mv.studio.section`), plus compact **Expand All** and **Collapse All** icon buttons pinned right in the bar so they are 1 click away on **every** section with zero extra vertical height.
3. **Grouped Effect Sections & Deprioritized Management:** Moves infrequent **Preset Management**, **Diagnostics (Frame time)**, and **Admin Access** down to the deprioritized `Preset` section at the bottom in DOM order, with a live dirty-state indicator dot on the `Preset` tab.
4. **Compact Inline Lucide 16px SVG Icon Toolbars:** Converts repetitive multi-row text action buttons (Header Pop-out/Close, Layer actions & utilities, Warp Field Add/Remove, Preset actions, Folder actions, Import/Export actions, Expand/Collapse All) into compact single-row icon toolbars with full `aria-label`, `title`, helper bar wiring, and `>= 44px` mobile touch targets.
5. **American English UI Copy Only:** Normalizes all Studio UI labels, tooltips, helper bar copy, and toast messages to American English (`Randomize`, `Favorite`/`Favorites`, `Color`, `Organize`) while keeping internal schema/storage keys backward-compatible.

---

## 2. Data & Persistence Contract (`src/studio/studioView.ts`)

Add section type and persistence helpers alongside the existing `StudioView` helpers in `src/studio/studioView.ts`, and re-export them from `src/studio/studio.ts`:

```ts
export type StudioSection = 'layers' | 'look' | 'react' | 'preset';

export const STUDIO_SECTION_KEY = 'mv.studio.section';

export const STUDIO_SECTIONS: readonly {
  id: StudioSection;
  label: string;
  description: string;
}[] = [
  {
    id: 'layers',
    label: 'Layers',
    description: 'Edit the layer stack, blend/opacity/trails, and per-layer effect settings.',
  },
  {
    id: 'look',
    label: 'Look',
    description: 'Edit Feedback and Post effects, Warp Field operators, and Vary / Mashup tools.',
  },
  {
    id: 'react',
    label: 'React',
    description: 'Inspect ⚡ Active Links, edit Audio Links & Morphs, beat Reactions, and Global Director.',
  },
  {
    id: 'preset',
    label: 'Preset',
    description: 'Manage preset details, folders, tags, transitions, save/export/undo actions, frame time, and admin access.',
  },
];

export function isStudioSection(value: unknown): value is StudioSection {
  return value === 'layers' || value === 'look' || value === 'react' || value === 'preset';
}
```

- `sessionSection: StudioSection | null = null` (in-memory fallback when `localStorage` is unavailable or throws).
- `loadStudioSection(): StudioSection`: reads `globalThis.localStorage?.getItem(STUDIO_SECTION_KEY)`; if `isStudioSection(raw)` returns `raw`, else returns `sessionSection ?? 'layers'`.
- `saveStudioSection(section: StudioSection): void`: updates `sessionSection = section` and writes `globalThis.localStorage?.setItem(STUDIO_SECTION_KEY, section)` inside `try { ... } catch {}`.
- Re-export `STUDIO_SECTION_KEY`, `STUDIO_SECTIONS`, `isStudioSection`, `loadStudioSection`, `saveStudioSection`, and `type StudioSection` from `src/studio/studio.ts`.

---

## 3. Inline Lucide 16px SVG Icon Registry & Icon-Only Button Contract (`src/studio/adminControls.ts`)

Extend the existing inline SVG helper in `src/studio/adminControls.ts` (zero icon packages, zero icon fonts):

### 3.1 `StudioIconName` & SVG Attributes
- Extend `StudioIconName` and `STUDIO_ICON_PATHS` with inline Lucide 16px vector paths:
  - Existing: `'crown'`, `'alert-triangle'`
  - Header actions: `'external-link'` (Pop out Studio), `'x'` (Close Studio)
  - Section bar fold controls: `'chevrons-down'` (Expand All), `'chevrons-up'` (Collapse All)
  - Layer actions & utilities: `'copy'` (Duplicate), `'arrow-up'` (Move up), `'arrow-down'` (Move down), `'trash-2'` (Remove / Delete), `'plus'` (Add layer / Add warp operator), `'shuffle'` (Randomize this layer)
  - Preset, Folder & Import/Export actions: `'save'` (Save), `'file-plus'` (Save as…), `'undo-2'` (Undo), `'redo-2'` (Redo), `'folder-plus'` (Add folder), `'pencil'` (Rename folder), `'download'` (Export .json), `'upload'` (Import .json…), `'folder-down'` (Export library), `'folder-up'` (Import library…)
- `createStudioIconSvg(doc, name)` MUST set on the `<svg>` element:
  - `class="ui-icon"`
  - `data-icon="<name>"`
  - `viewBox="0 0 24 24"`
  - `width="16"`
  - `height="16"`
  - `fill="none"`
  - `stroke="currentColor"`
  - `stroke-width="1.75"`
  - `stroke-linecap="round"`
  - `stroke-linejoin="round"`
  - `aria-hidden="true"`

### 3.2 `attachIconOnlyButton` Helper (`src/studio/adminControls.ts`)
Export `attachIconOnlyButton(elementOrButton: unknown, iconName: StudioIconName, ariaLabel: string, tooltip?: string): void`:
1. Calls `attachButtonIcon(elementOrButton, iconName, true)` so the `<svg class="ui-icon" data-icon="...">` is inserted inside `.tp-btnv_b` (or directly in a native `<button>`) before `.tp-btnv_t`.
2. Adds class `'studio-icon-only'` on the outer Tweakpane blade element (`.tp-btnv`) and `'studio-icon-btn'` on the clickable button element (`btnEl`), so CSS visually hides `.tp-btnv_t` while **preserving `btn.title` in Tweakpane** (ensuring 100% of existing `studio.test.ts` button lookups by `b.title` continue to pass).
3. Sets `aria-label = ariaLabel` and `title = tooltip ?? ariaLabel` on `btnEl`.
4. Every icon-only button MUST also be wired to `.studio-helper-bar` via `this.attachHelp(btn, label, description)` (or `attachControlHelper`).
5. **Admin Crown & Two-Tap Delete Invariants:**
   - When `entry.builtin && isAdmin`, the `Save System Preset` button MUST use `'crown'` as its icon (`data-icon="crown"`) so existing admin crown assertions in `studio.test.ts` remain green; `Promote to System Preset` and `Exit Admin Mode` likewise keep `'crown'`.
   - When `Delete` is armed (`DELETE_ARMED_LABEL = 'Tap again to delete'`), keep `del.title = DELETE_ARMED_LABEL`, add `.studio-delete-armed` on `del.element`, and update `aria-label` / `title` to `DELETE_ARMED_LABEL` (restoring `'Delete'` on disarm) so the armed state is visually unmistakable and all two-tap tests pass unchanged.

### 3.3 Header Actions (`.studio-head`)
In `Studio` constructor (`src/studio/studio.ts`):
- **Close button (`#studio-close`):** Replace visible text with inline Lucide `'x'` 16px SVG (`createStudioIconSvg(doc, 'x')`), add `'ui-icon-btn'` and `'studio-head-btn'` classes, ensure `aria-label="Close Studio"` and `title="Close Studio (E)"`, and keep `this.attachHelp(closeBtn, 'Close Studio', 'Close the Studio and go back to the visuals.')`.
- **Pop-out button (`#studio-popout`):** When `.studio-head` exists and `#popout-status` is not present (docked Studio, not inside `popout.html`), inject `<button type="button" id="studio-popout" class="ui-icon-btn studio-head-btn" aria-label="Pop out Studio" title="Pop out Studio into its own window (Shift+E)">` containing `createStudioIconSvg(doc, 'external-link')` inside a `.studio-head-actions` flex group alongside `#studio-close` (inserting before `#studio-close`). Clicking `#studio-popout` triggers `doc.getElementById('popout-open')?.click()` (reusing the existing `openPopout` handler in `src/main.ts` without modifying `index.html` or `src/main.ts`), and wires `this.attachHelp(popoutBtn, 'Pop out Studio', 'Open Studio in its own floating window (Shift+E).')`.

---

## 4. Always-Visible Top Anchor (`.studio-preset-anchor`)

### 4.1 `buildStudioPresetThumb` (`src/studio/presetPicker.ts`)
- Preserve the exact signature and contract of `buildStudioPresetThumb(doc, id, name, thumbUrl?)` unchanged:
  - Root element: `<div class="studio-preset-thumb" data-preset-id="<id>">`.
  - When `thumbUrl` is present: appends `<img src="..." alt="" width={THUMB_WIDTH} height={THUMB_HEIGHT} loading="lazy" decoding="async" />`.
  - Otherwise: adds `.studio-preset-thumb-fallback`, sets `aria-hidden="true"`, and sets `textContent = thumbnailFallbackLabel(name)`.
- Existing Slice 32.459 unit tests in `src/studio/studio.test.ts` MUST continue to pass unchanged.

### 4.2 Anchor Mounting (`src/studio/studio.ts`)
- Directly at the top of `buildPanel(id)`, create the `Preset` binding (`pane.addBinding(pick, 'id', { label: 'Preset', options: ids })`), wire `renderPresetSelectHierarchy(selectEl, session, id)`, and build the thumb via `buildStudioPresetThumb(doc, id, entry.preset.name)`.
- Wrap the thumb and `presetBinding.element` inside `<div class="studio-preset-anchor">`:
  - Insert `anchor` immediately before `presetBinding.element` using `presetBinding.element.before(anchor)` (falling back to `parentElement.insertBefore(anchor, presetBinding.element)` when needed).
  - Safely reparent `presetBinding.element` into `anchor`: call `(presetBinding.element as any).remove?.()` before `anchor.append(thumb, presetBinding.element)` so both real DOM and `MockElement` in `studio.test.ts` keep a clean single-parent tree with zero duplicate nodes.
- `.studio-preset-anchor` is **never** tagged with `data-studio-section` and remains visible across all 4 tabs.

---

## 5. Sticky Quick-Switch Section Bar & Pinned Fold Controls (`.studio-section-bar`)

### 5.1 Markup & Accessibility
- Mount `<div class="studio-section-bar">` immediately after `.studio-preset-anchor` (via `(anchor as any).after?.(bar)` or fallback to `presetBinding.element.after?.(bar)` / `this.body.append(bar)`). `.studio-section-bar` is **never** tagged with `data-studio-section` and stays sticky at the top across all 4 tabs.
- Inside `.studio-section-bar`, mount two flex children:
  1. `<div class="studio-section-nav ui-segmented" role="tablist" aria-label="Studio sections">` containing the 4 buttons from `STUDIO_SECTIONS` in exact order:
     1. `Layers` (`data-section="layers"`, default active)
     2. `Look` (`data-section="look"`)
     3. `React` (`data-section="react"`)
     4. `Preset` (`data-section="preset"`)
     - Each tab button has:
       - `type = 'button'`
       - `className = 'ui-segmented__opt studio-section-tab'`
       - `role = 'tab'`
       - `data-section = sec.id`
       - `aria-selected = 'true' | 'false'`
       - `tabIndex = 0 | -1` (roving tabindex: active tab is `0`, inactive tabs are `-1`)
       - Visible text label `sec.label`.
       - Wired with `this.attachHelp(btn, sec.label, sec.description)` so hovering or focusing any tab updates `.studio-helper-bar`.
  2. `<div class="studio-section-fold-actions">` (outside `role="tablist"` for valid ARIA) containing the pinned compact icon-only **Expand All** and **Collapse All** buttons:
     - Create `expandBtn = pane.addButton({ title: 'Expand All' })` and `collapseBtn = pane.addButton({ title: 'Collapse All' })` on `pane`.
     - Wire `expandBtn.on('click', () => this.expandAll())` and `collapseBtn.on('click', () => this.collapseAll())`.
     - Call `attachIconOnlyButton(expandBtn, 'chevrons-down', 'Expand All', 'Expand all collapsible sections')` and `attachIconOnlyButton(collapseBtn, 'chevrons-up', 'Collapse All', 'Collapse all collapsible sections')`.
     - Wire `this.attachHelp(expandBtn, 'Expand All', 'Open all collapsible Studio parameter sections and groups.')` and `this.attachHelp(collapseBtn, 'Collapse All', 'Close all collapsible Studio parameter sections and groups.')`.
     - Reparent `(expandBtn.element as any).remove?.()`, `(collapseBtn.element as any).remove?.()`, and `foldActions.append(expandBtn.element, collapseBtn.element)` so they are untagged, always visible on **every** section (`Layers`, `Look`, `React`, `Preset`), and toggle `expanded` on all `activePane.folders` (preserving the existing `studio.test.ts` contract while visibly expanding/collapsing the active section's folders immediately on every tab).
- **Dirty Indicator on `Preset` Tab:**
  - Inside the `Preset` tab button, append `<span class="studio-tab-dirty-dot" aria-hidden="true"></span>` (hidden by default via `dot.hidden = true`).
  - Store references `this.presetTabBtn` and `this.presetDirtyDot` on `Studio`.
  - In `refreshDirtyState()` (and at the end of `buildPanel()`), compute `const dirty = Boolean(this.id && this.opts.session.isDirty(this.id))`:
    - `this.presetDirtyDot.hidden = !dirty`
    - Add/remove class `'studio-tab-dirty'` on `this.presetTabBtn` using `classList.add` / `classList.remove` (never `classList.toggle` so `MockElement` in `studio.test.ts` works reliably).
    - Set `this.presetTabBtn.setAttribute('data-dirty', dirty ? 'true' : 'false')` and `this.presetTabBtn.setAttribute('aria-label', dirty ? 'Preset (unsaved changes)' : 'Preset')`.

### 5.2 Keyboard Navigation
- On `keydown` on each tab button (or on the `.studio-section-nav` container):
  - `ArrowRight`: activate next section in `STUDIO_SECTIONS` (wraps from `'preset'` to `'layers'`).
  - `ArrowLeft`: activate previous section in `STUDIO_SECTIONS` (wraps from `'layers'` to `'preset'`).
  - `Home`: activate `'layers'`.
  - `End`: activate `'preset'`.
  - Call `ev.preventDefault?.()`, `this.setActiveSection(nextId)`, and `(nextBtn as any).focus?.()`.

### 5.3 Public API & Zero-Rebuild Section Switching
- `Studio` holds `private activeSection: StudioSection` initialized from `loadStudioSection()` in the constructor.
- Public methods on `Studio`:
  - `getActiveSection(): StudioSection` — returns `this.activeSection`.
  - `setActiveSection(section: StudioSection): void` — if `!isStudioSection(section)` return; sets `this.activeSection = section`, calls `saveStudioSection(section)`, and calls `this.applyActiveSection()`.
- **Zero-Rebuild Guarantee:**
  - All Tweakpane bindings, buttons, and folders remain mounted in the single `Pane` instance (`pane.bindings`, `pane.buttons`, `pane.folders`, `this.sectionFolders`, and `collectPaneControls` in `studio.test.ts` remain 100% intact).
  - Track tagged elements in `private sectionElements: Record<StudioSection, { el: HTMLElement; isVisible?: () => boolean }[]> = { layers: [], look: [], react: [], preset: [] }` (reset at the start of `buildPanel()`).
  - Helper `tagSection(section: StudioSection, target: any, isVisible?: () => boolean): void` accepts an `HTMLElement` or any Tweakpane blade/button/folder (`target?.element ?? target`):
    - Sets `el.setAttribute('data-studio-section', section)`.
    - Pushes `{ el, isVisible }` into `this.sectionElements[section]`.
  - `applyActiveSection()`:
    - Updates every tab button's `aria-selected` (`'true'` / `'false'`) and `tabIndex` (`0` / `-1`).
    - For each section `sec` in `STUDIO_SECTIONS` and each `{ el, isVisible }` in `this.sectionElements[sec.id]`:
      - If `sec.id === this.activeSection`: `el.classList?.remove?.('studio-section-hidden')`, `el.hidden = isVisible ? !isVisible() : false`.
      - Else: `el.classList?.add?.('studio-section-hidden')`, `el.hidden = true`.
  - At the end of `buildPanel()`, call `this.applyActiveSection()` and `this.refreshDirtyState()` so the persisted section and dirty dot are restored immediately across `bind(id)` rebuilds.

---

## 6. Exact Section Membership, Icon Toolbars & DOM Order

Every control mounted in `Studio.buildPanel(id)` belongs to either the always-visible top chrome or exactly one of the 4 sections, built in this exact DOM order:

### Top Chrome (Always Visible — Untagged)
1. `.studio-head`: Title (`Studio`), admin badge (when admin), and `.studio-head-actions` compact icon buttons: Pop-out (`external-link`) + Close (`x`).
2. `.studio-preset-anchor` containing `.studio-preset-thumb` + `Preset` (`id`) dropdown.
3. `.studio-section-bar`: `.studio-section-nav.ui-segmented` (`role="tablist"`: `Layers | Look | React | Preset`) + `.studio-section-fold-actions` (`Expand All` `chevrons-down`, `Collapse All` `chevrons-up`).

### Section 1: `Layers` (`data-studio-section="layers"`, default)
1. When `preset.layers.length > 0`:
   - `Layer` selector (`selected`)
   - `Layer on` (`enabled`)
   - `Keep when randomizing` (`locked`)
   - `Layer seed (0 = new each time)` (`seed`)
   - `buildLayerControls(...)` returning `{ opacityBinding, blendBinding, trailsBinding }` — tag all 3 with `'layers'` (preserving inline `⚡` reactive opacity drawer).
   - `Solo (preview only)` (`solo`)
   - `Mute (preview only)` (`mute`)
   - Compact single-row `.studio-icon-toolbar.studio-layer-actions` wrapper (tagged `'layers'`) containing the 5 compact icon-only buttons:
     - `Randomize this layer` (`shuffle`)
     - `Duplicate layer` (`copy`)
     - `Move layer up` (`arrow-up`)
     - `Move layer down` (`arrow-down`)
     - `Remove layer` (`trash-2`)
     (Insert `layerActionsBar` before the first button element, call `btn.element.remove?.()` on all 5, and append all 5 into `layerActionsBar`.)
2. `Add layer` inline row (`.studio-inline-action-row.studio-add-layer-row`, tagged `'layers'`):
   - `Add layer` (`type`) selector + compact icon-only `Add this layer` button (`plus`).
3. Per-layer collapsible effect folders (`1. Shape`, `2. Particles`, etc.) created via `this.bindSection(...)` — tag each section's top-level folder (`res.folders[0]`) with `'layers'`.

### Section 2: `Look` (`data-studio-section="look"`)
1. `Feedback and post` collapsible folder created via `this.bindSection(...)` — tag top-level folder with `'look'`.
2. **Warp Field** editor (`bindWarpEditor`):
   - Separator (if present, tagged `'look'`)
   - `Warp operator` selector (tagged `'look'`)
   - `New warp operator` selector + compact icon-only `Add warp operator` (`plus`) and `Remove warp operator` (`trash-2`, when an operator is selected) buttons in a compact `.studio-icon-toolbar.studio-warp-actions` (or `.studio-inline-action-row` + toolbar, tagged `'look'`).
   - `Operator type` selector (tagged `'look'`)
   - `Operator on` toggle (tagged `'look'`)
   - `Warp operator N: <Label>` collapsible folder (top-level folder tagged `'look'`)
3. **Vary & Mashup**:
   - Separator (tagged `'look'`)
   - `Randomize (within safe ranges)` button (tagged `'look'`)
   - `Mutate (±10%)` button (tagged `'look'`)
   - `Look from` dropdown (when `mashupIds.length > 0`, tagged `'look'`)
   - `Mashup: use that look on these layers` button (when `mashupIds.length > 0`, tagged `'look'`)

### Section 3: `React` (`data-studio-section="react"`)
1. `⚡ Active Links` overview folder (`bindActiveLinksOverview`, tagged `'react'`).
2. **Audio Links & Morphs** (`bindLinkEditor` + `bindMorphEditor`):
   - Separator (tagged `'react'`)
   - `Link or morph a setting` selector
   - `Add audio link` button OR (`Source`, `Amount (share of range)`, `Smoothing`, optional `LFO rate (Hz)`, `Source now (0–1)`, `Remove audio link`)
   - `Add morph (swing to a second value)` button OR (`Morph to`, `Morph rate (cycles/s)`, `Remove morph`)
3. **Reactions** (`bindReactionEditor`):
   - Separator (tagged `'react'`)
   - `Reaction style` selector
   - `Reaction` selector
   - `Add reaction` button
   - `When`, optional `Every how many beats` / `Every how many seconds`, `What happens`, `Which control`, `Amount (share of range)`, `Ease time (s)`, `Remove reaction`
4. **`Global Director`** folder (`dirFolder`, containing `buildGlobalDirectorControls(...)` + `Use global camera` + `Use global color`) — tag `dirFolder` with `'react'`.

### Section 4: `Preset` (`data-studio-section="preset"`, Bottom of DOM, Deprioritized)
1. Built-in `Category` indicator + `.studio-readonly-hint` (when `entry.builtin && !isAdmin`) OR admin `Subfolder` selector (when `entry.builtin && isAdmin`).
2. `Name` binding.
3. User `Folder` selector + compact single-row icon toolbar `.studio-icon-toolbar.studio-folder-actions` (`Add folder` `folder-plus`, `Rename folder` `pencil`, `Delete folder` `trash-2`, when `!entry.builtin`, tagged `'preset'`).
4. `Favorite` binding (internal tag value `'favourite'` unchanged for storage compatibility).
5. `Skip in auto-cycle` binding.
6. `Transition style` binding.
7. `Transition seconds` binding.
8. `Custom blend time` binding + `Blend time (s)` binding tagged via `tagSection('preset', blendSecBinding, () => !blendSecBinding.hidden)` so `blendSecBinding` stays hidden when `customBlend` is `false` even after switching to the `Preset` tab.
9. `Display time (s, 0 = auto-cycle timer)` binding.
10. `.studio-tiles` preset action toolbars (tagged `'preset'`), organized as two compact single-row icon toolbars:
    - **Preset Actions Row (`.studio-icon-toolbar.studio-preset-actions`):**
      - `Save` (`save`) / `Save (built-in, read-only)` (`save`) / `Save System Preset` (`crown` — preserves admin crown test contract)
      - `Save as…` (`file-plus`)
      - `Duplicate` (`copy`)
      - `Undo` (`undo-2`)
      - `Redo` (`redo-2`)
      - `Delete` (`trash-2`, when `!entry.builtin || isAdmin`; shows `.studio-delete-armed` when armed)
      - `Promote to System Preset` (`crown`, when `!entry.builtin && isAdmin`)
    - **Import/Export Row (`.studio-icon-toolbar.studio-io-actions`):**
      - `Export .json` (`download`)
      - `Import .json…` (`upload`)
      - `Export library` (`folder-down`)
      - `Import library…` (`folder-up`)
11. **Diagnostics:** separator (tagged `'preset'`) + `Frame time ms (60 fps ≤ 16.7)` binding.
12. **Admin Access:** separator (tagged `'preset'`) + `Admin Access` / `Exit Admin Mode` button at the very bottom.

---

## 7. American English Copy Normalization Contract (Slice 33.1)

All visible Studio UI labels, tooltips, helper bar descriptions, and toast messages MUST use American English spellings only:
- **`src/studio/studio.ts`:**
  - `'Favourite'` -> `'Favorite'` (label, helper bar, `.studio-readonly-hint`, library export description `'favorites'`). Keep internal tag value `'favourite'` in `preset.tags` unchanged.
  - `'Organise this user preset...'` -> `'Organize this user preset...'`
  - `'Randomise (within safe ranges)'` -> `'Randomize (within safe ranges)'`
  - `'Randomise this layer'` -> `'Randomize this layer'`
  - `'Keep when randomising'` -> `'Keep when randomizing'`
  - Helper bar & toast strings: `'Randomise'` -> `'Randomize'`, `'Layer randomised...'` -> `'Layer randomized...'`, `'Randomised (undo to go back)'` -> `'Randomized (undo to go back)'`.
  - `'Use global colour'` -> `'Use global color'` (label & helper bar `'color mood'`). Keep internal preset property `directorProfile.useGlobalColour` unchanged.
- **`src/studio/controlBuilders.ts`:**
  - Normalize Global Director helper descriptions (`colour` -> `color`, `colours` -> `colors`, `recolours` -> `recolors`).
- **`src/studio/studio.test.ts`:**
  - Update matching UI copy assertions (e.g., `.studio-readonly-hint` expecting `'Favorite'`) and add explicit assertions verifying American English labels (`Favorite`, `Randomize`, `Keep when randomizing`, `Randomize this layer`, `Use global color`).

---

## 8. Smart `⚡ Active Links` Jump Contract

In `Studio.refreshActiveLinksOverview(id, preset)`:
1. **Layer Opacity Jump (`activeOpacityLayers`):**
   - Call `this.setActiveSection('layers')`.
   - If `this.selected !== index`, update `this.selected = index` and call `this.bind(id)` (which preserves `this.activeSection === 'layers'`).
   - Expand `reg.folders`, call `reg.handle.openDrawer()`, and `scrollIntoView({ block: 'nearest', behavior: 'smooth' })`.
2. **Parameter Target Jump (`activeTargets`):**
   - Determine target section:
     - If `target.warpIndex !== undefined || target.meterKey.startsWith('F.') || target.meterKey.startsWith('P.') || target.meterKey.startsWith('W')` -> `'look'`.
     - Otherwise (layer parameter `L...`) -> `'layers'`.
   - Call `this.setActiveSection(targetSection)`.
   - If `target.warpIndex !== undefined && this.warpIndex !== target.warpIndex`, update `this.warpIndex = target.warpIndex` and call `this.bind(id)` (which preserves `this.activeSection === 'look'`).
   - Expand `reg.folders`, call `reg.handle.openDrawer()`, and `scrollIntoView({ block: 'nearest', behavior: 'smooth' })`.

---

## 9. Compact Harness UI Styling Contract (Slice 33.2)

All styles in `src/style.css`, `src/app.css`, and `src/ui/style.css` MUST:
- Use **only** Harness UI tokens (`--surface`, `--surface-raised`, `--surface-sunken`, `--line`, `--line-strong`, `--mid`, `--text`, `--text-muted`, `--accent`, `--on-accent`, `--warn`, `--focus`, `--radius-0`, `--radius-control`, `--space-*`).
- Contain **zero** `backdrop-filter` and **zero** faux-neon glows/shadows (must pass `node .harness/design-system/floor-check.mjs --neon src`).
- Preserve solid square chrome (`--radius-0` / `--radius-control`) and settled motion (no motion on Studio parameter rows).

### 9.1 Required CSS Rules
- **Header Icon Actions (`.studio-head-actions`, `.studio-head-btn`):**
  - `.studio-head-actions`: `display: inline-flex; align-items: center; gap: 4px; margin-left: auto;`
  - `.studio-head-btn`: compact `28px × 28px` desktop (`min-width: 28px; min-height: 28px; padding: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--radius-control);`), `>= 44px × 44px` on `< 600px`.
- **`.studio-preset-anchor`:**
  - `display: flex; flex-direction: column; gap: 4px; margin-bottom: 4px;`
  - Compact `.studio-preset-thumb`: `width: 100%; max-height: 108px; aspect-ratio: 16 / 9; overflow: hidden; background: var(--surface-sunken); border: 1px solid var(--line); border-radius: var(--radius-0); margin-bottom: 2px; display: flex; align-items: center; justify-content: center;` with `img { width: 100%; height: 100%; object-fit: cover; display: block; }`.
- **`.studio-section-bar` (Sticky Section Switcher + Pinned Fold Controls):**
  - `position: sticky; top: 0; z-index: 6; display: flex; align-items: stretch; gap: 4px; margin: 2px 0 6px; padding: 2px; background: var(--surface-sunken); border: 1px solid var(--line); border-radius: var(--radius-0); box-shadow: none;`
  - `.studio-section-nav`: `flex: 1 1 auto; min-width: 0; display: flex; gap: 2px; padding: 0; border: 0; background: transparent;`
  - `.studio-section-nav .ui-segmented__opt`: `flex: 1 1 0; min-width: 0; min-height: 28px; padding: 0 var(--space-1); font-size: var(--ui-text-size); line-height: 1.15; border-radius: var(--radius-0); white-space: nowrap;`
  - `.studio-section-nav .ui-segmented__opt[aria-selected="true"]`: `background: var(--accent); border-color: transparent; color: var(--on-accent); font-weight: 600;`
  - `.studio-section-fold-actions`: `display: inline-flex; align-items: center; gap: 2px; flex-shrink: 0; border-left: 1px solid var(--line); padding-left: 4px;`
  - `.studio-tab-dirty-dot`: `display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--warn); margin-left: 4px; flex-shrink: 0;`
  - `.studio-tab-dirty-dot[hidden]`: `display: none;`
  - `.studio-section-nav .ui-segmented__opt[aria-selected="true"] .studio-tab-dirty-dot`: `background: var(--on-accent);`
- **`.studio-section-hidden`:**
  - `.studio .studio-section-hidden`: `display: none !important;`
- **Compact Icon Toolbars (`.studio-icon-toolbar`, `.studio-icon-only`, `.studio-icon-btn`, `.studio-inline-action-row`):**
  - `.studio .studio-icon-toolbar`: `display: flex; flex-wrap: nowrap; align-items: center; gap: 4px; margin: 4px 0;`
  - `.studio .studio-icon-toolbar > .tp-btnv`: `flex: 1 1 0; margin: 0; min-width: 0;`
  - `.studio .studio-icon-only .tp-btnv_t`: `position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;` (visually hidden while keeping button text accessible & testable).
  - `.studio .studio-icon-only .tp-btnv_b`, `.studio .studio-icon-btn`: `display: inline-flex; align-items: center; justify-content: center; width: 100%; min-width: 28px; min-height: 28px; height: 28px; padding: 0 4px; border-radius: var(--radius-control);`
  - `.studio .studio-section-fold-actions .studio-icon-only .tp-btnv_b`: `width: 28px; min-width: 28px; height: 28px; min-height: 28px; padding: 0;`
  - `.studio .studio-inline-action-row`: `display: flex; align-items: center; gap: 4px; margin: 2px 0;` with the dropdown blade `flex: 1 1 auto; min-width: 0;` and the adjacent icon button `flex: 0 0 auto; width: 28px;`.
  - `.studio .studio-delete-armed .tp-btnv_b`: `border-color: var(--warn); color: var(--warn);` (clear visual warning state during two-tap Delete confirmation).
  - `.studio .studio-tiles`: `display: flex; flex-direction: column; gap: 4px; margin: 4px 0;`
- **Compact Desktop Density (`@media (min-width: 600px)`):**
  - `.studio`: `--tp-container-unit-size: 22px; --tp-container-unit-spacing: 3px;`
- **Mobile Touch Targets (`@media (max-width: 599px)`):**
  - `.studio .studio-head-btn`: `min-width: 44px; min-height: 44px;`
  - `.studio .studio-section-nav .ui-segmented__opt`: `min-height: 44px;`
  - `.studio .studio-icon-only .tp-btnv_b`, `.studio .studio-icon-btn`, `.studio .studio-section-fold-actions .studio-icon-only .tp-btnv_b`: `min-width: 44px; min-height: 44px; height: 44px;`
  - `.studio .studio-inline-action-row .studio-icon-only`: `width: 44px;`
- **Pop-out Studio (`popout.html`):**
  - Full-width `#studio.studio` keeps `.studio-preset-thumb` capped at `max-height: 108px` (`object-fit: cover`), `.studio-section-bar` full width, and `.studio-helper-bar` sticky at the bottom (`z-index: 10`).

---

## 10. Test Plan (`src/studio/studio.test.ts`)

### Slice 33.1 Tests
1. **Persistence (`studioView.ts`):** `loadStudioSection()` defaults to `'layers'`; `saveStudioSection('look')` persists under `mv.studio.section`; invalid storage values fall back to `'layers'`.
2. **Always-Visible Anchor, Header Icon Actions & Sticky Section Bar:**
   - Header `.studio-head` has compact icon buttons for Pop-out (`#studio-popout`, `data-icon="external-link"`) and Close (`#studio-close`, `data-icon="x"`), each with `aria-label`, `title`, and helper bar wiring.
   - `.studio-preset-anchor` contains `.studio-preset-thumb` and the `Preset` `<select>` without `data-studio-section`.
   - `.studio-section-bar` contains `.studio-section-nav` (`role="tablist"` with 4 `role="tab"` buttons `Layers`, `Look`, `React`, `Preset`) AND `.studio-section-fold-actions` with compact icon-only `Expand All` (`chevrons-down`) and `Collapse All` (`chevrons-up`) buttons that remain visible across **every** tab and toggle `expanded` on all `activePane.folders`.
3. **Inline Lucide 16px SVG Icon Toolbars:**
   - Layer actions/utilities (`Randomize this layer`, `Duplicate layer`, `Move layer up`, `Move layer down`, `Remove layer`, `Add this layer`), Warp Field (`Add warp operator`, `Remove warp operator`), Folder actions (`Add folder`, `Rename folder`, `Delete folder`), Preset actions (`Save`, `Save as…`, `Duplicate`, `Undo`, `Redo`, `Delete`), and Import/Export actions (`Export .json`, `Import .json…`, `Export library`, `Import library…`) all render inline Lucide 16px SVG icons (`stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`, `fill="none"`), set `aria-label` and `title`, and wire into the helper bar.
4. **Zero-Rebuild Tab Switching & DOM Membership:**
   - Default active section is `'layers'`; switching to `'look'`, `'react'`, and `'preset'` toggles `.studio-section-hidden` and `hidden` without recreating `Pane` and respects `customBlend === false` keeping `Blend time (s)` hidden.
5. **Keyboard Navigation:** `ArrowRight`, `ArrowLeft`, `Home`, `End` on tab buttons cycle sections cleanly and update `aria-selected` / `tabIndex`.
6. **Dirty Indicator on `Preset` Tab:** When `session.isDirty(id)` transitions from `false` to `true`, `.studio-tab-dirty-dot` becomes visible (`hidden === false`), `data-dirty="true"`, and clears on save.
7. **Smart `⚡ Active Links` Jump:** Clicking a layer link jump row switches `activeSection` to `'layers'`; clicking a feedback/post/warp jump row switches `activeSection` to `'look'` before opening the drawer.
8. **American English Copy:** Studio UI labels and helper bar copy use American English (`Favorite`, `Randomize`, `Keep when randomizing`, `Randomize this layer`, `Use global color`, `Organize`) with zero British spellings (`Favourite`, `Randomise`, `Colour`, `Organise`) in Studio UI strings.
9. **Backwards Compatibility:** All existing `collectPaneControls`, `buildStudioPresetThumb`, `Expand All`/`Collapse All`, `Admin` crown icon (`data-icon="crown"`), `Two-tap Delete`, `Blend time`, and `Reactive Slider` tests pass.

### Slice 33.2 Tests
1. Verify CSS contract assertions (reading `src/style.css`, `src/app.css`, `src/ui/style.css`):
   - `.studio-preset-thumb` defines `max-height: 108px` and `object-fit: cover`.
   - `.studio-section-bar` defines `position: sticky`, `.studio-section-nav [aria-selected="true"]` uses `var(--accent)` / `var(--on-accent)`, and `.studio-section-fold-actions` styles the pinned fold buttons.
   - `.studio-icon-toolbar`, `.studio-icon-only`, and `.studio-icon-btn` style compact single-row icon toolbars (`28px` desktop) while `< 600px` preserves `>= 44px` touch targets for `.studio-head-btn`, `.studio-section-nav`, `.studio-section-fold-actions`, and `.studio-icon-only` / `.studio-icon-btn`.
   - `.studio-section-hidden` hides inactive sections.
   - Zero `backdrop-filter` in `src/style.css`, `src/app.css`, and `src/ui/style.css`.

---

## 11. Slice 33.3 Visual Parity Fixes

Post-deployment browser inspection identified 7 concrete visual/layout parity bugs against the approved mockup. All 7 fixes are scoped to `src/studio/studio.ts`, `src/style.css`, `src/app.css`, and `src/studio/studio.test.ts` (zero `backdrop-filter`, Harness UI tokens only):

1. **Single crisp downward caret on Tweakpane `<select>` (`.studio .tp-lstv_s`):**
   - Global `select` styling in `src/style.css` (`min-height: 44px`, `padding: .4rem .8rem`, etc.) and `.studio .tp-lstv_s` (`line-height: var(--ui-text-lh)`) conflict with Tweakpane's native `.tp-lstv_s` / `.tp-lstv_m` layout, causing a second white `▾` to wrap below the selected text.
   - Scope/override `.studio .tp-lstv_s` cleanly: `min-height: 0; height: var(--cnt-usz); line-height: var(--cnt-usz); padding: 0 22px 0 6px; border: 0; appearance: none;` and ensure `.tp-lstv_m` renders a single crisp right-aligned caret with zero wrapping.
2. **Hide redundant Tweakpane root `Preset Studio` title bar (`.studio .tp-rotv_b`):**
   - `.studio-head` already displays `Studio` + Pop-out/Close icons; Tweakpane's root `.tp-rotv_b` bar (`Preset Studio`, 33px tall) duplicates the header and wastes vertical space.
   - Hide `.studio .tp-rotv_b { display: none; }` while keeping the root pane always expanded.
3. **Full-width icon toolbar distribution (`.studio .studio-icon-toolbar > .tp-lblv`):**
   - Tweakpane wraps each icon button in `.tp-lblv.tp-lblv-nol.studio-icon-only`, so `.studio-icon-toolbar > .tp-btnv` never matched, leaving buttons bunched on the left with ~140px empty space on the right.
   - Update the selector to `.studio .studio-icon-toolbar > .tp-lblv` with `flex: 1 1 0; min-width: 0; padding: 0; margin: 0;` and set `.tp-lblv_v`, `.tp-btnv`, and `.tp-btnv_b` inside it to `width: 100%; min-width: 0;` so toolbars fill the row evenly.
4. **Center `.studio-section-fold-actions` icons cleanly:**
   - Remove `.tp-lblv` horizontal padding (`padding: 0`) inside `.studio .studio-section-fold-actions > .tp-lblv` so the Expand All / Collapse All buttons sit cleanly centered inside `28×28` without `.tp-btnv_b` overflowing `.tp-btnv`.
5. **Prevent sticky scroll occlusion (`.studio-section-bar` covering `.studio-head`):**
   - Make `.studio` `overflow: hidden` (flex column) and `.studio-body` `flex: 1 1 auto; min-height: 0; overflow-y: auto;` so `.studio-head` stays permanently pinned at the top, `.studio-helper-bar` stays pinned at the bottom, and `.studio-section-bar` (`position: sticky; top: 0`) sticks cleanly *below* `.studio-head` without ever occluding Pop-out/Close.
6. **Inline `New warp operator` + `Add warp operator` (`+`) row on `Look` tab (`src/studio/studio.ts`):**
   - Wrap the `New warp operator` selector and `Add warp operator` (`+`) icon button in `.studio-inline-action-row` (tagged `'look'`), matching `Add layer` + `Add this layer` on `Layers`, so `+` sits inline to the right of the dropdown instead of wrapping onto its own row.
7. **Eliminate initial false-positive `Preset` dirty dot & compact read-only hint:**
   - Ensure `.studio-tab-dirty-dot` on the `Preset` tab is hidden when Studio opens on an unmodified preset (only shown when the preset actually has unsaved edits).
   - Compact `.studio-readonly-hint` in the `Preset` section (smaller padding and tighter line-height).

### Slice 33.3 Tests (`src/studio/studio.test.ts`)
- Verify CSS rules for `.studio .tp-lstv_s` (`min-height: 0`, `appearance: none`), `.studio .tp-rotv_b` (`display: none`), `.studio .studio-icon-toolbar > .tp-lblv`, `.studio .studio-section-fold-actions > .tp-lblv` (`padding: 0`), and `.studio` / `.studio-body` scroll containment (`overflow: hidden` / `overflow-y: auto`).
- Verify `New warp operator` + `Add warp operator` are wrapped inside `.studio-inline-action-row` on the `Look` tab.
- Verify `.studio-tab-dirty-dot` is `hidden === true` on initial open of an unmodified preset, and only becomes visible after an actual edit makes the preset dirty.
