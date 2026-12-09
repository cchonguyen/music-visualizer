// Preset Studio panel. Built with Tweakpane (MIT), which is loaded only here; the renderer does not use it.
// Sections: preset bar (switch, folders, favourite and skip tags, save, save as, duplicate, delete,
// export, import, library, undo, redo, admin promote), vary (randomise, mutate, mashup, lock per layer),
// Global Director, layer stack (select, enable, solo, mute, duplicate, add, remove, reorder), settings for
// every enabled layer plus Feedback, Warp field and Post (built from the schema, each with its ⚡ music
// link drawer from reactiveSlider.ts), links, reactions, morphs, ⚡ Active Links and a frame-time readout.
// Value edits go straight to the live layers. Layer-list edits rebuild the scene.
// The Studio class lives here. Its labels, helper bar, preset picker, editor helpers, view choice and control
// builders live in the sibling modules (Slice 31.7) and are re-exported below, so existing imports keep working.
import { Pane, type ButtonApi } from 'tweakpane';
import '../ui/style.css';
import { assetImportMessage, isLayerRendered } from '../presets/session';
import { LAYER_FACTORIES, applyPresetToScene, applyValues, hasLinks, readWarpOps, valuesOf } from '../presets/loader';
import { WARP_OP_LABELS, WARP_OP_MAX, isWarpOpType, warpOpSpecs, type WarpOpType } from '../presets/warpOps';
import { LAYER_SPECS } from '../presets/layerSchemas';
import { SCHEMAS, SYSTEM_SUBFOLDER_LABELS, formatLayerType, getSystemSubfolder, type SystemSubfolder } from '../presets/builtin';
import { AUDIO_SOURCES, BLEND_SECONDS_SPEC, LFO_RATE_DEFAULT, LFO_RATE_MAX, LFO_RATE_MIN, LINK_COOLDOWN_DEFAULT, MORPH_RATE_DEFAULT, MORPH_RATE_MAX, MORPH_RATE_MIN, PRESET_BLEND_MAX_SEC, PRESET_BLEND_MIN_SEC, PRESET_DISPLAY_MAX_SEC, PRESET_DISPLAY_MIN_SEC, SECONDS_SPEC, STYLE_SPEC, TRAILS_SPEC, TRANSITION_STYLES, clampBlendSec, clampDisplaySec, type Preset, type Settings, type Setting } from '../presets/format';
import { summarizeAudioLink } from '../presets/linkRecipes';
import type { ReactiveSliderHandle } from './reactiveSlider';
import { MAX_LAYER_SEED, applyMashup, mutateSettings, newLayerSeed, randomiseLayerSettings, randomiseSettings } from '../presets/variation';
import type { PresetSession, SessionEntry, UserPresetFolder } from '../presets/session';
import { attachSwipeDismiss, exportLibraryFile, importLibraryFromPicker } from '../ui/controls';
import { requestThumbnailRecapture, subscribeThumbnailCaptured } from '../ui/thumbnails';
import { layoutFeedbackPost, type ParamSpec } from '../presets/schema';
import { showToast } from '../ui/toast';
import {
  MAX_REACTIONS,
  REACTION_AMOUNT_MAX,
  REACTION_EASE_MAX,
  REACTION_EVERY_BEATS_MAX,
  REACTION_EVERY_SECONDS_MAX,
  REACTION_EVERY_SECONDS_MIN,
  RESPONSE_TYPES,
  TRIGGER_TYPES,
  type TriggerType,
} from '../presets/reactions';
import { parseReactionStyle } from '../presets/reactionStyles';
import {
  EXPERIENCE_MODES,
  CAMERA_MODES,
  COLOR_MOODS,
  TRIGGER_CADENCES,
  getGlobalDirector,
} from '../render/globalDirector';
import { type IAdminGateway, adminGateway as defaultAdminGateway } from '../presets/adminGateway';
import {
  ADMIN_BADGE_LABEL,
  DELETE_LABEL,
  DELETE_ARMED_LABEL,
  SYSTEM_SUBFOLDER_OPTIONS,
  getAdminActionLabel,
  renderAdminBadge,
  promptAdminLogin,
  adminLogout,
  saveSystemPresetAction,
  deleteSystemPresetAction,
  setSystemPresetSubfolderAction,
  promoteUserPresetAction,
  attachIconOnlyButton,
  attachIconAndLabelButton,
  updateButtonVisibleLabel,
  createStudioIconSvg,
  type StudioIconName,
} from './adminControls';

import { AUDIO_SOURCE_LABELS, TRANSITION_STYLE_LABELS, formatEnumOptionLabel, TRIGGER_LABELS, RESPONSE_LABELS } from './labels';
export { AUDIO_SOURCE_LABELS, TRANSITION_STYLE_LABELS, ENUM_OPTION_LABELS, formatEnumOptionLabel, TRIGGER_LABELS, RESPONSE_LABELS } from './labels';
import { type ControlHelperDescriptor, renderHelperContent, attachControlHelper } from './helperBar';
export { STUDIO_HELPER_IDLE_TEXT, renderHelperContent, attachControlHelper, attachSpecHelper, isChangedFromDefault, attachResetControl } from './helperBar';
export type { ControlHelperDescriptor } from './helperBar';
import { buildStudioPresetThumb, renderPresetSelectHierarchy } from './presetPicker';
export { buildStudioPresetThumb, SYSTEM_OPTGROUP_LABELS, renderPresetSelectHierarchy } from './presetPicker';
import { formatLayerTitle, formatLayerLabel, warpTypeOptions, newWarpOperator, fillWarpParams, describeWarpOperator, REACTION_STYLE_GLOBAL, reactionStyleOptions, reactionTargetKey, parseReactionTargetKey, reactionTargets, newReaction, triggerOf, describeReaction, linkTargets } from './editorHelpers';
export { formatLayerTitle, formatLayerLabel, warpTypeOptions, newWarpOperator, fillWarpParams, describeWarpOperator, REACTION_STYLE_GLOBAL, reactionStyleOptions, reactionTargetKey, parseReactionTargetKey, reactionTargets, newReaction, triggerOf, describeReaction, linkTargets } from './editorHelpers';
export type { ReactionTargetChoice } from './editorHelpers';
import { STUDIO_SECTIONS, isStudioSection, loadStudioSection, saveStudioSection, type StudioSection } from './studioView';
export { STUDIO_VIEW_KEY, loadStudioView, saveStudioView, isSpecShown, STUDIO_SECTION_KEY, STUDIO_SECTIONS, isStudioSection, loadStudioSection, saveStudioSection } from './studioView';
export type { StudioView, StudioSection } from './studioView';
import { type ReactiveSectionContext, isLinkableSpecType, morphTargetFor, defaultLayer, buildLayerControls, mergeSettings, bindSection, buildGlobalDirectorControls } from './controlBuilders';
export { defaultLayer, buildLayerControls, mergeSettings, bindSection, bindSpec, buildGlobalDirectorControls } from './controlBuilders';
export type { ReactiveSectionContext, OpacityReactiveOptions } from './controlBuilders';
export { EXPERIENCE_MODES, CAMERA_MODES, COLOR_MOODS, TRIGGER_CADENCES, ADMIN_BADGE_LABEL };

/** One control change, reported through StudioOptions.onEdit. layerIndex is the index in preset.layers, or null outside layers. */
export interface StudioEdit {
  presetId: string;
  section: string;
  layerIndex: number | null;
  name: string;
  value: number | boolean | string;
}

export interface StudioOptions {
  session: PresetSession;
  /** Make a preset the one on screen (main.ts keeps the key handling and the toast). */
  switchTo: (id: string) => void;
  /** Called after a control changes. Used by the pop-out (slice 22.6). Unset in the main window, so nothing changes there. */
  onEdit?: (edit: StudioEdit) => void;
  /** Latest frame time in ms, for the readout. */
  frameMs?: () => number;
  /** Live link value (0..1) for a key `${presetId}L${layerIndexAmongEnabled}.${name}` or `${presetId}F.${name}`. */
  linkMeter?: (key: string) => number | undefined;
  /** Live resolved parameter value for a key `${presetId}L${k}.${name}`, `${presetId}F.${name}`, `${presetId}P.${name}`, or `${presetId}W${w}.${name}`. */
  linkResolved?: (key: string) => number | undefined;
  /** Current calm-mode flag for scaling modulation preview bands. */
  isCalm?: () => boolean;
  /** Optional custom Pane factory for testing in node / mock environments. */
  paneFactory?: (options: { container: HTMLElement; title: string }) => any;
  /** Optional Admin Gateway instance for verifying administrative capabilities. */
  adminGateway?: IAdminGateway;
}

/** Frame budget at 60 fps. The readout turns into a warning above this. */
const FRAME_BUDGET_MS = 16.7;

/** A first Delete tap stays armed for this long. A second tap inside the window deletes. */
export const DELETE_CONFIRM_MS = 3000;

/** Text for the Delete live region: the armed prompt while armed, empty otherwise (slice 11.4). */
export function deleteAnnouncement(armed: boolean): string {
  return armed ? DELETE_ARMED_LABEL : '';
}

/** Trim a typed preset name. Empty or whitespace-only names are rejected with a short message. */
export function validatePresetName(raw: string): { ok: true; name: string } | { ok: false; message: string } {
  const name = raw.trim();
  if (name === '') return { ok: false, message: 'Enter a name first.' };
  return { ok: true, name };
}

/** Two-tap Delete state. With no arm (`armedAt` null) a tap arms and returns the time it armed.
 * A tap inside `windowMs` of the arm confirms and returns to unarmed.
 */
export function nextDeleteTap(armedAt: number | null, now: number, windowMs: number = DELETE_CONFIRM_MS): { confirm: boolean; armedAt: number | null } {
  if (armedAt !== null && now - armedAt >= 0 && now - armedAt < windowMs) return { confirm: true, armedAt: null };
  return { confirm: false, armedAt: now };
}

/** Default layer type added in the Studio ("Add layer"). */
export const DEFAULT_ADD_LAYER_TYPE = 'shape';

type FolderLike = { title?: string; expanded?: boolean; children?: unknown[] };

function folderChildren(node: unknown): FolderLike[] {
  const kids = (node as FolderLike | null | undefined)?.children;
  return Array.isArray(kids) ? (kids as FolderLike[]).filter((k) => typeof k?.expanded === 'boolean') : [];
}

/** Paths ("Section/Group") of every folder currently open, so a rebuild can reopen them. */
function collectOpenFolders(pane: unknown, prefix = '', out = new Set<string>()): Set<string> {
  for (const f of folderChildren(pane)) {
    const path = `${prefix}/${f.title ?? ''}`;
    if (f.expanded) out.add(path);
    collectOpenFolders(f, path, out);
  }
  return out;
}

function restoreOpenFolders(pane: unknown, open: Set<string>, prefix = ''): void {
  for (const f of folderChildren(pane)) {
    const path = `${prefix}/${f.title ?? ''}`;
    if (open.has(path)) f.expanded = true;
    restoreOpenFolders(f, open, path);
  }
}

export class Studio {
  private pane: Pane | null = null;
  private id = '';
  private selected = 0;
  private addType = DEFAULT_ADD_LAYER_TYPE;
  /** Layers (by index in the preset) that randomise and mutate skip. Reset when the layer list changes. */
  private locked = new Set<number>();
  private monitor = { ms: 0 };
  private linkTarget = '';
  /** Which warp operator is open in the warp editor, and which type "Add" creates (Slice 18.4). */
  private warpIndex = 0;
  private warpAddType: WarpOpType = 'radial';
  /** Which reaction is open in the reaction editor (Slice 17.6). */
  private reactionIndex = 0;
  private linkMonitor = { value: 0 };
  /** Delete two-tap state: when the first tap armed it, its timer, and the button it lives on. */
  private deleteArmedAt: number | null = null;
  private deleteTimer: number | undefined;
  private deleteBtn: ButtonApi | null = null;
  private saveBtn: ButtonApi | null = null;
  private undoBtn: ButtonApi | null = null;
  private redoBtn: ButtonApi | null = null;
  private frameTimeBinding: { refresh?: () => void } | null = null;
  private linkMonitorBinding: { refresh?: () => void } | null = null;
  private frameTimer: ReturnType<typeof setInterval> | null = null;
  /** Polite live region that announces the "Tap again" state of Delete. */
  private readonly deleteLive: HTMLElement;
  /** The in-panel "Save as" name field, when open. */
  private saveAsField: HTMLElement | null = null;
  /** The active inline prompt or confirmation row inside `.studio-body`, when open. */
  private inlinePromptEl: HTMLElement | null = null;
  /** Fixed bottom helper bar element for parameter descriptions & warnings (Slice 9.8). */
  readonly helperBar: HTMLElement;
  /** Preset select element in the DOM (Slice 10.3). */
  private presetSelectEl: HTMLSelectElement | null = null;
  /** Admin Gateway instance for verifying administrative capabilities (Slice 11.4). */
  private adminGateway: IAdminGateway;
  private adminUnsubscribe?: () => void;
  private directorUnsubscribe?: () => void;
  private thumbUnsubscribe?: () => void;
  private previewFrameEl: HTMLElement | null = null;
  private adminBadgeEl: HTMLElement | null = null;
  /** All collapsible section and group folders in the active panel. */
  private sectionFolders: Array<{ expanded: boolean }> = [];
  /** Inline reactive slider handles bound in the current panel. */
  private reactiveHandles: ReactiveSliderHandle[] = [];
  private openReactiveDrawer: ReactiveSliderHandle | null = null;
  private switchingReactiveDrawer = false;
  private reactiveTargets = new Map<
    string,
    {
      handle: ReactiveSliderHandle;
      folders: Array<{ expanded: boolean }>;
      element?: HTMLElement;
      apply?: () => void;
    }
  >();
  private activeLinksHostEl: HTMLElement | null = null;
  private rafId: number | null = null;
  /** Quick-switch effect section state & DOM references (Stage 33). */
  private activeSection: StudioSection;
  private sectionTabs = new Map<StudioSection, HTMLButtonElement>();
  private presetTabBtn: HTMLButtonElement | null = null;
  private presetDirtyDot: HTMLElement | null = null;
  private sectionElements: Record<StudioSection, Array<{ el: HTMLElement; isVisible?: () => boolean }>> = {
    layers: [],
    look: [],
    react: [],
    preset: [],
  };

  /** Where the Tweakpane pane is built (the header with Close stays in the container). */
  private readonly body: HTMLElement;
  /** The element that had focus before the panel opened; focus returns to it on close. */
  private opener: HTMLElement | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly opts: StudioOptions,
  ) {
    this.activeSection = loadStudioSection();
    this.adminGateway =
      this.opts.adminGateway ??
      this.opts.session.getAdminGateway?.() ??
      defaultAdminGateway;

    if (typeof this.opts.session.setAdminGateway === 'function' && !this.opts.session.getAdminGateway?.()) {
      this.opts.session.setAdminGateway(this.adminGateway);
    }

    if (this.adminGateway && typeof this.adminGateway.subscribe === 'function') {
      this.adminUnsubscribe = this.adminGateway.subscribe(() => {
        this.refreshPresetDropdown();
        this.refresh();
      });
    }

    this.thumbUnsubscribe = subscribeThumbnailCaptured((id, url) => {
      this.refreshPresetThumbnail(id, url);
    });

    const doc = container.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
    this.body = container.querySelector<HTMLElement>('.studio-body') ?? container;
    container.setAttribute('role', 'dialog');
    container.setAttribute('aria-modal', 'false');
    container.setAttribute('aria-label', 'Studio');

    this.deleteLive = doc ? doc.createElement('div') : ({} as HTMLElement);
    if (typeof this.deleteLive.setAttribute === 'function') {
      this.deleteLive.setAttribute('role', 'status');
      this.deleteLive.setAttribute('aria-live', 'polite');
    }
    if (this.deleteLive.style) {
      this.deleteLive.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;';
    }
    if (typeof container.append === 'function') {
      container.append(this.deleteLive);
    }

    const existingHelper = container.querySelector<HTMLElement>('.studio-helper-bar');
    if (existingHelper) {
      this.helperBar = existingHelper;
    } else {
      this.helperBar = doc ? doc.createElement('div') : ({} as HTMLElement);
      this.helperBar.className = 'studio-helper-bar';
      this.helperBar.setAttribute('role', 'status');
      this.helperBar.setAttribute('aria-live', 'polite');
      container.append(this.helperBar);
    }
    renderHelperContent(this.helperBar, null);

    const closeBtn = container.querySelector<HTMLButtonElement>('#studio-close');
    if (closeBtn) {
      closeBtn.classList?.add('ui-icon-btn', 'studio-head-btn');
      closeBtn.setAttribute('aria-label', 'Close Studio');
      closeBtn.setAttribute('title', 'Close Studio (E)');
      closeBtn.title = 'Close Studio (E)';
      if (doc) {
        const closeIcon = createStudioIconSvg(doc, 'x');
        if (closeIcon) {
          if (typeof closeBtn.replaceChildren === 'function') {
            closeBtn.replaceChildren(closeIcon);
          } else {
            closeBtn.textContent = '';
            closeBtn.appendChild?.(closeIcon);
          }
        }
      }
      closeBtn.addEventListener('click', () => this.setVisible(false));
      this.attachHelp(closeBtn, 'Close Studio', 'Close the Studio and go back to the visuals.');
    }

    const head = container.querySelector<HTMLElement>('.studio-head');
    const isPopoutWindow = Boolean(
      doc?.getElementById?.('popout-status') || container.querySelector?.('#popout-status'),
    );
    if (head && doc && !isPopoutWindow && !container.querySelector?.('#studio-popout')) {
      let actions = head.querySelector<HTMLElement>('.studio-head-actions');
      if (!actions) {
        actions = doc.createElement('div');
        actions.className = 'studio-head-actions';
        if (closeBtn && typeof closeBtn.before === 'function') {
          closeBtn.before(actions);
        } else {
          head.append(actions);
        }
      }
      const popoutBtn = doc.createElement('button');
      popoutBtn.type = 'button';
      popoutBtn.id = 'studio-popout';
      popoutBtn.setAttribute('id', 'studio-popout');
      popoutBtn.className = 'ui-icon-btn studio-head-btn';
      popoutBtn.setAttribute('aria-label', 'Pop out Studio');
      popoutBtn.setAttribute('title', 'Pop out Studio into its own window (Shift+E)');
      popoutBtn.title = 'Pop out Studio into its own window (Shift+E)';
      const popoutIcon = createStudioIconSvg(doc, 'external-link');
      if (popoutIcon) popoutBtn.appendChild?.(popoutIcon);
      popoutBtn.addEventListener('click', () => {
        doc.getElementById?.('popout-open')?.click?.();
      });
      this.attachHelp(popoutBtn, 'Pop out Studio', 'Open Studio in its own floating window (Shift+E).');
      if (closeBtn) {
        (closeBtn as { remove?: () => void }).remove?.();
        actions.append(popoutBtn, closeBtn);
      } else {
        actions.append(popoutBtn);
      }
    }

    this.adminBadgeEl = renderAdminBadge(container, this.isAdmin());
    // Swipe down on a phone sheet closes Studio (slice 11.6). Same path as the Close button, so focus returns.
    attachSwipeDismiss(container, () => this.setVisible(false));
    // Any pointer or key action outside the Delete button disarms a pending Delete.
    const disarmOnOther = (ev: Event) => {
      if (this.deleteArmedAt === null) return;
      if (this.deleteBtn?.element.contains(ev.target as Node)) return;
      this.disarmDelete();
    };
    this.body.addEventListener('pointerdown', disarmOnOther, true);
    this.body.addEventListener('keydown', disarmOnOther, true);
    this.frameTimer = setInterval(() => {
      if (!this.visible || !this.pane) return;
      this.monitor.ms = this.opts.frameMs?.() ?? 0;
      this.frameTimeBinding?.refresh?.();
      this.linkMonitorBinding?.refresh?.();
      this.refreshDirtyState();
    }, 500);
  }

  private readonly onHelper = (info: ParamSpec | ControlHelperDescriptor | null): void => {
    renderHelperContent(this.helperBar, info);
  };

  private attachHelp(
    elementOrBlade: any,
    label: string,
    description: string,
    extra?: { warning?: string; intense?: boolean },
  ): void {
    attachControlHelper(elementOrBlade, { label, description, ...extra }, this.onHelper);
  }

  get defaultAddType(): string {
    return this.addType;
  }

  /** Current active Studio effect section (`layers` | `look` | `react` | `preset`). */
  getActiveSection(): StudioSection {
    return this.activeSection;
  }

  /** Switch the visible Studio effect section without rebuilding Tweakpane. */
  setActiveSection(section: StudioSection): void {
    if (!isStudioSection(section)) return;
    this.activeSection = section;
    saveStudioSection(section);
    this.applyActiveSection();
  }

  private tagSection(section: StudioSection, target: any, isVisible?: () => boolean): void {
    const el = (target?.element ?? target) as HTMLElement | null;
    if (!el || typeof el !== 'object') return;
    el.setAttribute?.('data-studio-section', section);
    this.sectionElements[section].push({ el, isVisible });
  }

  private setShortCheckboxLabel(binding: any, shortLabel: string, fullLabel: string): void {
    const el = binding?.element as HTMLElement | undefined;
    if (!el) return;
    const labelEl = el.querySelector?.('.tp-lblv_l') as HTMLElement | null;
    if (labelEl) {
      labelEl.textContent = shortLabel;
      labelEl.setAttribute?.('title', fullLabel);
    }
    const inputEl = (el.querySelector?.('input[type="checkbox"]') ?? el.querySelector?.('input')) as HTMLElement | null;
    inputEl?.setAttribute?.('aria-label', fullLabel);
  }

  private wrapInCard(
    doc: Document | null,
    section: StudioSection,
    cardClass: string,
    elements: Array<HTMLElement | null | undefined>,
  ): HTMLElement | null {
    if (!doc) return null;
    const valid = elements.filter((el): el is HTMLElement => Boolean(el));
    if (valid.length === 0) return null;
    const card = doc.createElement('div');
    card.className = `studio-card ${cardClass}`.trim();
    const first = valid[0]!;
    if (typeof (first as any).before === 'function') {
      (first as any).before(card);
    } else if (first.parentElement && typeof first.parentElement.insertBefore === 'function') {
      first.parentElement.insertBefore(card, first);
    } else {
      this.body.append(card);
    }
    for (const el of valid) {
      (el as any)?.remove?.();
      card.append(el);
    }
    this.tagSection(section, card);
    return card;
  }

  private createBtnGroup(
    doc: Document,
    elements: Array<HTMLElement | null | undefined>,
    extraClass = '',
  ): HTMLElement {
    const group = doc.createElement('div');
    group.className = extraClass ? `studio-btn-group ${extraClass}` : 'studio-btn-group';
    for (const el of elements) {
      if (!el) continue;
      (el as any)?.remove?.();
      group.append(el);
    }
    return group;
  }

  private mountInFolder(
    folder: any,
    elements: Array<HTMLElement | null | undefined>,
  ): void {
    const folderEl = folder?.element as HTMLElement | undefined;
    const mount =
      (folderEl && typeof folderEl.querySelector === 'function' ? folderEl.querySelector<HTMLElement>('.tp-fldv_c') : null) ??
      folderEl ??
      this.body;
    for (const el of elements) {
      if (!el) continue;
      (el as any)?.remove?.();
      if (typeof (mount as any).append === 'function') {
        (mount as any).append(el);
      } else if (typeof (mount as any).appendChild === 'function') {
        (mount as any).appendChild(el);
      }
    }
  }

  private applyActiveSection(): void {
    for (const [secId, btn] of this.sectionTabs) {
      const isActive = secId === this.activeSection;
      btn.setAttribute?.('aria-selected', isActive ? 'true' : 'false');
      btn.tabIndex = isActive ? 0 : -1;
      btn.setAttribute?.('tabindex', isActive ? '0' : '-1');
    }
    for (const sec of STUDIO_SECTIONS) {
      const isActive = sec.id === this.activeSection;
      for (const { el, isVisible } of this.sectionElements[sec.id]) {
        if (isActive) {
          el.classList?.remove?.('studio-section-hidden');
          el.hidden = isVisible ? !isVisible() : false;
        } else {
          el.classList?.add?.('studio-section-hidden');
          el.hidden = true;
        }
      }
    }
  }

  /** Show or hide the panel. Opening moves focus into it (after bind); closing returns focus to the opener. */
  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    if (visible) {
      this.opener =
        typeof document !== 'undefined' &&
        typeof HTMLElement !== 'undefined' &&
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      this.container.hidden = false;
      if (
        this.adminGateway &&
        !this.adminGateway.isAdmin() &&
        typeof this.adminGateway.checkCloudflareAccess === 'function'
      ) {
        void this.adminGateway.checkCloudflareAccess();
      }
      this.syncLiveOverlayLoop();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => this.focusFirst());
      }
    } else {
      this.container.hidden = true;
      this.stopLiveOverlayLoop();
      const back = this.opener;
      this.opener = null;
      if (back?.isConnected) back.focus();
    }
  }

  private focusFirst(): void {
    if (!this.visible) return;
    const first = this.body.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled), select, textarea');
    (first ?? this.container.querySelector<HTMLElement>('#studio-close'))?.focus();
  }

  get visible(): boolean {
    return !this.container.hidden;
  }

  isAdmin(): boolean {
    return Boolean(this.adminGateway?.isAdmin());
  }

  getAdminGateway(): IAdminGateway {
    return this.adminGateway;
  }

  get adminBadge(): HTMLElement | null {
    return this.adminBadgeEl;
  }

  get footer(): HTMLElement | null {
    return null;
  }

  /** Re-render the preset hierarchy dropdown without a full pane rebuild (Slice 10.3). */
  refreshPresetDropdown(): void {
    const el = this.presetSelectEl ?? this.body.querySelector<HTMLSelectElement>('select');
    if (el) {
      renderPresetSelectHierarchy(el, this.opts.session, this.id);
    }
  }

  /** Live-update the active preset's preview thumbnail in place without rebuilding the pane (Slice 33.7). */
  private refreshPresetThumbnail(id: string, url: string): void {
    if (!id || id !== this.id) return;
    const frame =
      this.previewFrameEl ??
      this.container.querySelector?.<HTMLElement>('.studio-preset-preview-frame') ??
      null;
    if (!frame) return;
    const entry = this.opts.session.get(id);
    if (!entry) return;
    const doc = frame.ownerDocument ?? this.getDoc();
    if (!doc) return;
    const nextThumb = buildStudioPresetThumb(doc, id, entry.preset.name, url);
    const prevThumb = frame.querySelector?.('.studio-preset-thumb') ?? null;
    if (prevThumb) {
      if (typeof (prevThumb as { replaceWith?: (node: Node) => void }).replaceWith === 'function') {
        (prevThumb as { replaceWith: (node: Node) => void }).replaceWith(nextThumb);
      } else if (typeof (prevThumb as { before?: (node: Node) => void }).before === 'function') {
        (prevThumb as { before: (node: Node) => void }).before(nextThumb);
        (prevThumb as { remove?: () => void }).remove?.();
      }
    } else if (typeof frame.prepend === 'function') {
      frame.prepend(nextThumb);
    } else {
      frame.append(nextThumb);
    }
  }

  /** Synchronize active preset state and optgroup hierarchy in the Studio UI (Slice 11.4). */
  syncActivePresetInUI(id?: string): void {
    const targetId = id ?? this.id;
    this.refreshPresetDropdown();
    if (targetId) {
      this.bind(targetId);
    }
  }

  /** Refresh studio panel for the current preset (Slice 10.4). */
  refresh(): void {
    if (this.id) {
      this.syncActivePresetInUI(this.id);
    }
  }

  /** Initiate administrator login flow. */
  async handleAdminLogin(): Promise<{ success: boolean; error?: string }> {
    return await promptAdminLogin(this.adminGateway);
  }

  private getDoc(): Document | null {
    return this.body.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  }

  private insertPromptRow(row: HTMLElement): void {
    this.closeSaveAsField();
    this.closeInlinePrompt();
    if (typeof (this.body as any).prepend === 'function') {
      (this.body as any).prepend(row);
    } else if (this.body.firstChild && typeof (this.body.firstChild as any).before === 'function') {
      (this.body.firstChild as any).before(row);
    } else if (typeof this.body.append === 'function') {
      this.body.append(row);
    }
    this.inlinePromptEl = row;
  }

  private closeInlinePrompt(): void {
    if (!this.inlinePromptEl) return;
    if (typeof (this.inlinePromptEl as any).remove === 'function') {
      (this.inlinePromptEl as any).remove();
    } else {
      this.inlinePromptEl.parentElement?.removeChild?.(this.inlinePromptEl);
    }
    this.inlinePromptEl = null;
  }

  private openInlineTextPrompt(opts: {
    ariaLabel: string;
    labelText: string;
    confirmLabel: string;
    defaultValue?: string;
    helpLabel: string;
    helpDescription: string;
    onSubmit: (value: string) => string | void;
    onCancel?: () => void;
  }): void {
    const doc = this.getDoc();
    if (!doc) return;

    const row = doc.createElement('div');
    row.className = 'studio-inline-prompt';
    row.setAttribute('role', 'region');
    row.setAttribute('aria-label', opts.ariaLabel);

    const inputId = `studio-prompt-${Date.now()}`;
    const label = doc.createElement('label');
    label.className = 'studio-inline-prompt__label';
    label.setAttribute('for', inputId);
    label.textContent = opts.labelText;

    const input = doc.createElement('input');
    input.type = 'text';
    input.id = inputId;
    input.className = 'studio-inline-prompt__input';
    input.value = opts.defaultValue ?? '';
    input.setAttribute('aria-label', opts.labelText);

    const errorEl = doc.createElement('span');
    errorEl.className = 'studio-inline-prompt__error';
    errorEl.setAttribute('role', 'alert');

    const actions = doc.createElement('div');
    actions.className = 'studio-inline-prompt__actions';

    const confirmBtn = doc.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'ui-btn ui-btn--primary studio-inline-prompt__confirm';
    confirmBtn.textContent = opts.confirmLabel;

    const cancelBtn = doc.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ui-btn ui-btn--ghost studio-inline-prompt__cancel';
    cancelBtn.textContent = 'Cancel';

    const cancel = () => {
      this.closeInlinePrompt();
      opts.onCancel?.();
    };

    const submit = () => {
      const err = opts.onSubmit(input.value);
      if (typeof err === 'string' && err.length > 0) {
        errorEl.textContent = err;
        input.setAttribute('aria-invalid', 'true');
        (input as any).focus?.();
      }
    };

    input.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') {
        ev.preventDefault?.();
        submit();
      } else if (ev.key === 'Escape') {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        cancel();
      }
    });
    confirmBtn.addEventListener('click', submit);
    cancelBtn.addEventListener('click', cancel);

    this.attachHelp(input, opts.helpLabel, opts.helpDescription);
    this.attachHelp(confirmBtn, opts.confirmLabel, opts.helpDescription);
    this.attachHelp(cancelBtn, 'Cancel', 'Close this prompt without making changes.');

    actions.append(confirmBtn, cancelBtn);
    row.append(label, input, errorEl, actions);
    this.insertPromptRow(row);
    (input as any).focus?.();
    (input as any).select?.();
  }

  /** Promote a user preset to a system preset via inline subfolder picker. */
  handlePromoteUserPreset(id: string): void {
    const doc = this.getDoc();
    if (!doc) return;

    const row = doc.createElement('div');
    row.className = 'studio-inline-prompt';
    row.setAttribute('role', 'region');
    row.setAttribute('aria-label', 'Promote to System Preset');

    const selectId = `studio-promote-${Date.now()}`;
    const label = doc.createElement('label');
    label.className = 'studio-inline-prompt__label';
    label.setAttribute('for', selectId);
    label.textContent = 'Promote to system subfolder';

    const select = doc.createElement('select');
    select.id = selectId;
    select.className = 'studio-inline-prompt__select';
    select.setAttribute('aria-label', 'Target system subfolder');

    for (const [optLabel, optValue] of Object.entries(SYSTEM_SUBFOLDER_OPTIONS)) {
      const opt = doc.createElement('option');
      opt.value = optValue;
      opt.setAttribute('value', optValue);
      opt.textContent = optLabel;
      if (optValue === 'classics') {
        opt.selected = true;
        opt.setAttribute('selected', 'selected');
      }
      select.append(opt);
    }
    select.value = 'classics';

    const actions = doc.createElement('div');
    actions.className = 'studio-inline-prompt__actions';

    const confirmBtn = doc.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'ui-btn ui-btn--primary studio-inline-prompt__confirm';
    confirmBtn.textContent = 'Promote preset';

    const cancelBtn = doc.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ui-btn ui-btn--ghost studio-inline-prompt__cancel';
    cancelBtn.textContent = 'Cancel';

    const cancel = () => this.closeInlinePrompt();

    const submit = () => {
      const chosen = select.value || 'classics';
      this.closeInlinePrompt();
      try {
        const newId = promoteUserPresetAction(this.opts.session, id, () => chosen);
        if (newId) {
          this.refreshPresetDropdown();
          this.opts.switchTo(newId);
        }
      } catch (err) {
        showToast((err as Error).message);
      }
    };

    select.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Enter') {
        ev.preventDefault?.();
        submit();
      } else if (ev.key === 'Escape') {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        cancel();
      }
    });
    confirmBtn.addEventListener('click', submit);
    cancelBtn.addEventListener('click', cancel);

    this.attachHelp(select, 'Target system subfolder', 'Choose which built-in system folder receives this promoted preset.');
    this.attachHelp(confirmBtn, 'Promote preset', 'Promote this user preset into the selected built-in system folder.');
    this.attachHelp(cancelBtn, 'Cancel', 'Close without promoting this preset.');

    actions.append(confirmBtn, cancelBtn);
    row.append(label, select, actions);
    this.insertPromptRow(row);
    (select as any).focus?.();
  }

  dispose(): void {
    if (this.frameTimer !== null) {
      clearInterval(this.frameTimer);
      this.frameTimer = null;
    }
    this.stopLiveOverlayLoop();
    this.disposeReactiveHandles();
    this.closeSaveAsField();
    this.closeInlinePrompt();
    this.disarmDelete();
    if (this.directorUnsubscribe) {
      this.directorUnsubscribe();
      this.directorUnsubscribe = undefined;
    }
    if (this.adminUnsubscribe) {
      this.adminUnsubscribe();
      this.adminUnsubscribe = undefined;
    }
    if (this.thumbUnsubscribe) {
      this.thumbUnsubscribe();
      this.thumbUnsubscribe = undefined;
    }
    this.previewFrameEl = null;
    this.frameTimeBinding = null;
    this.linkMonitorBinding = null;
    this.pane?.dispose();
    this.pane = null;
  }

  handleNewFolder(presetId: string): void {
    this.openInlineTextPrompt({
      ariaLabel: 'New folder name',
      labelText: 'New folder name',
      confirmLabel: 'Create folder',
      defaultValue: '',
      helpLabel: 'New folder name',
      helpDescription: 'Enter a name for the new folder and move this preset into it.',
      onSubmit: (raw) => {
        const name = raw.trim();
        if (!name) return 'Enter a folder name.';
        this.closeInlinePrompt();
        const session = this.opts.session;
        try {
          const folder = session.createFolder(name);
          session.setPresetFolder(presetId, folder.id);
          showToast(`Created folder "${folder.name}"`);
          this.bind(presetId);
        } catch (err) {
          showToast((err as Error).message);
          this.bind(presetId);
        }
      },
      onCancel: () => {
        this.bind(presetId);
      },
    });
  }

  handleRenameFolder(presetId: string, folderId: string): void {
    const session = this.opts.session;
    const folders = typeof session.getFolders === 'function' ? session.getFolders() : [];
    const current = folders.find((f) => f.id === folderId);
    const currentName = current ? current.name : '';

    this.openInlineTextPrompt({
      ariaLabel: 'Rename folder',
      labelText: `Rename folder "${currentName}"`,
      confirmLabel: 'Rename folder',
      defaultValue: currentName,
      helpLabel: 'Rename folder',
      helpDescription: 'Enter a new name for this user preset folder.',
      onSubmit: (raw) => {
        const newName = raw.trim();
        if (!newName) return 'Enter a folder name.';
        this.closeInlinePrompt();
        if (newName === currentName) return;
        try {
          session.renameFolder(folderId, newName);
          showToast(`Folder renamed to "${newName}"`);
          this.bind(presetId);
        } catch (err) {
          showToast((err as Error).message);
        }
      },
    });
  }

  handleDeleteFolder(presetId: string, folderId: string): void {
    const doc = this.getDoc();
    if (!doc) return;
    const session = this.opts.session;
    const folders = typeof session.getFolders === 'function' ? session.getFolders() : [];
    const current = folders.find((f) => f.id === folderId);
    const folderName = current ? current.name : 'this folder';

    const row = doc.createElement('div');
    row.className = 'studio-inline-prompt studio-inline-prompt--danger';
    row.setAttribute('role', 'alertdialog');
    row.setAttribute('aria-label', 'Delete folder confirmation');

    const msg = doc.createElement('div');
    msg.className = 'studio-inline-prompt__label';
    msg.textContent = `Delete folder "${folderName}"? Presets inside will be moved to Unfiled.`;

    const actions = doc.createElement('div');
    actions.className = 'studio-inline-prompt__actions';

    // Safe choice on the left (Harness UI Dialog rule).
    const cancelBtn = doc.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ui-btn ui-btn--ghost studio-inline-prompt__cancel';
    cancelBtn.textContent = 'Cancel';

    const confirmBtn = doc.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'ui-btn ui-btn--danger studio-inline-prompt__confirm';
    confirmBtn.textContent = 'Delete folder';

    const cancel = () => this.closeInlinePrompt();
    const confirm = () => {
      this.closeInlinePrompt();
      try {
        session.deleteFolder(folderId);
        showToast(`Folder "${folderName}" deleted`);
        this.bind(presetId);
      } catch (err) {
        showToast((err as Error).message);
      }
    };

    row.addEventListener('keydown', (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault?.();
        ev.stopPropagation?.();
        cancel();
      }
    });
    cancelBtn.addEventListener('click', cancel);
    confirmBtn.addEventListener('click', confirm);

    this.attachHelp(cancelBtn, 'Cancel', 'Keep this folder and its preset assignments.');
    this.attachHelp(confirmBtn, 'Delete folder', 'Delete this folder and move its presets to Unfiled.');

    actions.append(cancelBtn, confirmBtn);
    row.append(msg, actions);
    this.insertPromptRow(row);
    (cancelBtn as any).focus?.();
  }

  /** (Re)build the panel for preset `id`. Call after every switch or structure change. */
  bind(id: string): void {
    const scroller = this.body.scrollTop > 0 ? this.body : (this.container.scrollTop > 0 ? this.container : this.body);
    const scrollTop = scroller?.scrollTop ?? 0;
    const open = collectOpenFolders(this.pane);
    this.buildPanel(id);
    if (open.size > 0) restoreOpenFolders(this.pane, open);
    if (scroller && scrollTop > 0) {
      scroller.scrollTop = scrollTop;
      // Folders animate open, so the content may still be short on this frame. Re-apply once it settles.
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          scroller.scrollTop = scrollTop;
        });
      }
    }
  }

  private buildPanel(id: string): void {
    this.id = id;
    this.disarmDelete();
    this.deleteBtn = null;
    this.saveBtn = null;
    this.undoBtn = null;
    this.redoBtn = null;
    this.frameTimeBinding = null;
    this.linkMonitorBinding = null;
    if (this.directorUnsubscribe) {
      this.directorUnsubscribe();
      this.directorUnsubscribe = undefined;
    }
    const staleFooter = this.container?.querySelector?.('.studio-footer');
    if (staleFooter && typeof (staleFooter as any).remove === 'function') {
      (staleFooter as any).remove();
    }
    this.stopLiveOverlayLoop();
    this.disposeReactiveHandles();
    this.openReactiveDrawer = null;
    this.reactiveTargets.clear();
    this.activeLinksHostEl = null;
    this.previewFrameEl = null;
    const oldPane = this.pane;
    this.pane = null;
    this.body.replaceChildren();
    if (oldPane) {
      const disposeOld = () => {
        try {
          oldPane.dispose();
        } catch {
          // Ignore views already disposed during teardown.
        }
      };
      if (typeof queueMicrotask === 'function') queueMicrotask(disposeOld);
      else disposeOld();
    }
    if (this.container && !this.container.contains(this.helperBar)) {
      this.container.append(this.helperBar);
    }
    renderHelperContent(this.helperBar, null);
    this.saveAsField = null;
    this.inlinePromptEl = null;
    this.presetSelectEl = null;
    this.sectionFolders = [];
    this.sectionTabs.clear();
    this.presetTabBtn = null;
    this.presetDirtyDot = null;
    this.sectionElements = { layers: [], look: [], react: [], preset: [] };
    const pane: Pane = this.opts.paneFactory
      ? (this.opts.paneFactory({ container: this.body, title: 'Preset Studio' }) as unknown as Pane)
      : new Pane({ container: this.body, title: 'Preset Studio' });
    this.pane = pane;
    if (
      this.opts.paneFactory &&
      (pane as any).element &&
      typeof this.body.contains === 'function' &&
      !this.body.contains((pane as any).element) &&
      typeof this.body.append === 'function'
    ) {
      this.body.append((pane as any).element);
    }
    const session = this.opts.session;
    const entry = session.get(id);
    if (!entry) return;
    const preset = entry.preset;
    const commitEdit = () => {
      session.commit(id);
      this.refreshDirtyState();
    };
    const doc = this.body.ownerDocument ?? (typeof document !== 'undefined' ? document : null);

    // --- Top Chrome: Always-Visible Preset Anchor & Sticky Section Bar -------------
    const categorized = typeof session.listCategorized === 'function' ? session.listCategorized() : null;
    const hierarchicalEntries: SessionEntry[] = categorized
      ? [
          ...categorized.system.showcase,
          ...categorized.system.flagship,
          ...categorized.system.classics,
          ...categorized.user.folders.flatMap((f) => f.entries),
          ...categorized.user.unfiled,
        ]
      : session.list();

    const allEntries = hierarchicalEntries.length > 0 ? hierarchicalEntries : session.list();
    const ids = Object.fromEntries(
      allEntries.map((e) => [e.preset.name + (e.builtin ? '' : ' (yours)'), e.id]),
    );
    const pick = { id };
    const presetBinding = pane.addBinding(pick, 'id', { label: 'Preset', options: ids });
    let lastSwitchedId = id;
    const onSelectPreset = (newId: string) => {
      if (newId && newId !== this.id && newId !== lastSwitchedId) {
        lastSwitchedId = newId;
        pick.id = newId;
        this.opts.switchTo(newId);
      }
    };
    presetBinding.on('change', (ev: { value: unknown }) => onSelectPreset(String(ev.value)));
    this.attachHelp(presetBinding, 'Preset', 'Switch to another preset. Built-in presets cannot be overwritten; your own presets can be edited and saved.');

    const selectEl = (presetBinding?.element?.querySelector?.('select') ?? this.body.querySelector?.('select')) as HTMLSelectElement | null;
    if (selectEl) {
      this.presetSelectEl = selectEl;
      renderPresetSelectHierarchy(selectEl, session, id);
      selectEl.addEventListener?.('change', () => onSelectPreset(selectEl.value));
    }

    let anchorEl: HTMLElement | null = null;
    if (doc && presetBinding?.element) {
      anchorEl = doc.createElement('div');
      anchorEl.className = 'studio-preset-anchor';
      const paneEl = (pane as any).element as HTMLElement | undefined;
      if (paneEl && paneEl.parentElement === this.body && typeof (paneEl as any).before === 'function') {
        (paneEl as any).before(anchorEl);
      } else if (typeof (presetBinding.element as any).before === 'function') {
        (presetBinding.element as any).before(anchorEl);
      } else if (typeof presetBinding.element.parentElement?.insertBefore === 'function') {
        presetBinding.element.parentElement.insertBefore(anchorEl, presetBinding.element);
      } else {
        this.body.append(anchorEl);
      }

      const previewFrame = doc.createElement('div');
      previewFrame.className = 'studio-preset-preview-frame';
      this.previewFrameEl = previewFrame;
      const thumb = buildStudioPresetThumb(doc, id, entry.preset.name);

      let categoryLabel = 'Custom';
      if (entry.builtin) {
        const sub = (typeof session.getSystemPresetSubfolder === 'function'
          ? session.getSystemPresetSubfolder(id)
          : entry.subfolder) ?? getSystemSubfolder(id) ?? 'classics';
        categoryLabel = SYSTEM_SUBFOLDER_LABELS[sub] ?? 'Built-in';
      } else {
        const folderId = typeof session.getPresetFolder === 'function' ? session.getPresetFolder(id) : entry.folderId;
        if (folderId) {
          const userFolders = typeof session.getFolders === 'function' ? session.getFolders() : [];
          const found = userFolders.find((f) => f.id === folderId);
          categoryLabel = found?.name ?? 'Custom';
        }
      }

      const layerCount = preset.layers.length;
      const metaLabel = `${layerCount} ${layerCount === 1 ? 'layer' : 'layers'}`;
      const overlay = doc.createElement('div');
      overlay.className = 'studio-preset-preview-overlay';
      const badgeEl = doc.createElement('span');
      badgeEl.className = 'studio-preset-badge';
      badgeEl.textContent = categoryLabel;
      const metaEl = doc.createElement('span');
      metaEl.className = 'studio-preset-meta';
      metaEl.textContent = metaLabel;
      overlay.append(badgeEl, metaEl);

      previewFrame.append(thumb, overlay);
      (presetBinding.element as any).remove?.();
      anchorEl.append(previewFrame, presetBinding.element);
    }

    // Sticky Quick-Switch Section Bar + Pinned Expand/Collapse All
    const expandBtn = pane.addButton({ title: 'Expand All' });
    const collapseBtn = pane.addButton({ title: 'Collapse All' });
    expandBtn.on('click', () => this.expandAll());
    collapseBtn.on('click', () => this.collapseAll());
    attachIconOnlyButton(expandBtn, 'chevrons-up-down', 'Expand All', 'Expand all collapsible sections');
    attachIconOnlyButton(collapseBtn, 'chevrons-down-up', 'Collapse All', 'Collapse all collapsible sections');
    this.attachHelp(expandBtn, 'Expand All', 'Open all collapsible Studio parameter sections and groups.');
    this.attachHelp(collapseBtn, 'Collapse All', 'Close all collapsible Studio parameter sections and groups.');

    if (doc) {
      const sectionBar = doc.createElement('div');
      sectionBar.className = 'studio-section-bar';

      const nav = doc.createElement('div');
      nav.className = 'studio-section-nav ui-segmented';
      nav.setAttribute('role', 'tablist');
      nav.setAttribute('aria-label', 'Studio sections');

      STUDIO_SECTIONS.forEach((sec, idx) => {
        const btn = doc.createElement('button') as HTMLButtonElement;
        btn.type = 'button';
        btn.className = 'ui-segmented__opt studio-section-tab';
        btn.setAttribute('role', 'tab');
        btn.setAttribute('data-section', sec.id);
        const isSelected = sec.id === this.activeSection;
        btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        btn.tabIndex = isSelected ? 0 : -1;
        btn.setAttribute('tabindex', isSelected ? '0' : '-1');

        if (sec.id === 'preset') {
          const dot = doc.createElement('span');
          dot.className = 'studio-tab-dirty-dot';
          dot.setAttribute('aria-hidden', 'true');
          dot.hidden = true;
          const labelNode = typeof doc.createTextNode === 'function' ? doc.createTextNode(sec.label) : sec.label;
          btn.append(labelNode, dot);
          this.presetTabBtn = btn;
          this.presetDirtyDot = dot;
        } else {
          btn.textContent = sec.label;
        }

        btn.addEventListener('click', () => this.setActiveSection(sec.id));
        btn.addEventListener('keydown', (ev: KeyboardEvent) => {
          let nextIdx: number | null = null;
          if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % STUDIO_SECTIONS.length;
          else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + STUDIO_SECTIONS.length) % STUDIO_SECTIONS.length;
          else if (ev.key === 'Home') nextIdx = 0;
          else if (ev.key === 'End') nextIdx = STUDIO_SECTIONS.length - 1;
          if (nextIdx === null) return;
          ev.preventDefault?.();
          const nextSec = STUDIO_SECTIONS[nextIdx]!.id;
          this.setActiveSection(nextSec);
          (this.sectionTabs.get(nextSec) as any)?.focus?.();
        });
        this.attachHelp(btn, sec.label, sec.description);
        this.sectionTabs.set(sec.id, btn);
        nav.append(btn);
      });

      const foldActions = doc.createElement('div');
      foldActions.className = 'studio-section-fold-actions studio-btn-group';
      (expandBtn.element as any)?.remove?.();
      (collapseBtn.element as any)?.remove?.();
      foldActions.append(expandBtn.element, collapseBtn.element);

      sectionBar.append(nav, foldActions);

      if (anchorEl && typeof (anchorEl as any).after === 'function') {
        (anchorEl as any).after(sectionBar);
      } else if (presetBinding?.element && typeof (presetBinding.element as any).after === 'function') {
        (presetBinding.element as any).after(sectionBar);
      } else {
        this.body.append(sectionBar);
      }
    }

    // Admin mode status (Slice 11.4)
    const isAdmin = this.isAdmin();
    this.adminBadgeEl = renderAdminBadge(this.container, isAdmin);

    const makeReactiveCtx = (
      scopePrefixOrFn: string | ((specName: string) => string),
      applyFn: () => void,
    ): ReactiveSectionContext => ({
      scopePrefix: typeof scopePrefixOrFn === 'string' ? scopePrefixOrFn : '',
      scopeForSpec: typeof scopePrefixOrFn === 'function' ? scopePrefixOrFn : undefined,
      onDrawerToggle: (handle) => {
        if (handle) {
          const prev = this.openReactiveDrawer;
          this.openReactiveDrawer = handle;
          if (prev && prev !== handle) {
            this.switchingReactiveDrawer = true;
            try {
              prev.closeDrawer();
            } finally {
              this.switchingReactiveDrawer = false;
            }
          }
        } else if (!this.switchingReactiveDrawer) {
          this.openReactiveDrawer = null;
        }
      },
      registerHandle: (handle) => {
        this.reactiveHandles.push(handle);
      },
      onReactiveMutate: (discrete, secApply) => {
        session.commit(id, Date.now(), discrete);
        this.refreshDirtyState();
        (secApply ?? applyFn)();
        this.refreshActiveLinksOverview(id, preset);
        this.syncLiveOverlayLoop();
      },
      onRegisterTarget: (meterKey, handle, folders, element, secApply) => {
        this.reactiveTargets.set(meterKey, {
          handle,
          folders,
          element,
          apply: secApply ?? applyFn,
        });
      },
    });

    // --- Section 1: Layers ----------------------------------------------------------
    this.selected = preset.layers.length === 0 ? 0 : Math.min(this.selected, preset.layers.length - 1);
    let layerSelectBinding: any = null;
    let layerOnBinding: any = null;
    let lockBinding: any = null;
    let seedBinding: any = null;
    let layerCtrls: { opacityBinding: any; blendBinding: any; trailsBinding: any } | null = null;
    let soloBinding: any = null;
    let muteBinding: any = null;
    let varyLayerBtn: ButtonApi | null = null;
    let dupLayerBtn: ButtonApi | null = null;
    let moveUpBtn: ButtonApi | null = null;
    let moveDownBtn: ButtonApi | null = null;
    let removeLayerBtn: ButtonApi | null = null;

    if (preset.layers.length > 0) {
      const layerOptions = Object.fromEntries(preset.layers.map((l, i) => [formatLayerLabel(l, i), i]));
      const sel = { selected: this.selected };
      layerSelectBinding = pane.addBinding(sel, 'selected', { label: 'Layer', options: layerOptions });
      layerSelectBinding.on('change', (ev: { value: unknown }) => {
        this.selected = Number(ev.value);
        this.bind(id);
      });
      layerSelectBinding?.element?.querySelector?.('select')?.setAttribute?.('aria-label', 'Selected layer');
      this.attachHelp(layerSelectBinding, 'Layer', 'Select which layer in the stack to inspect, reorder, or modify.');

      const layer = preset.layers[this.selected]!;
      layerOnBinding = pane.addBinding(layer as unknown as Record<string, unknown>, 'enabled', { label: 'Layer on' });
      layerOnBinding.on('change', () => this.structure());
      this.attachHelp(layerOnBinding, 'Layer on', 'Enable or disable the selected layer in the rendered scene.');

      const lock = { locked: this.locked.has(this.selected) };
      lockBinding = pane.addBinding(lock, 'locked', { label: 'Keep when randomizing' });
      lockBinding.on('change', (ev: { value: unknown }) => {
        if (ev.value) this.locked.add(this.selected);
        else this.locked.delete(this.selected);
      });
      this.attachHelp(lockBinding, 'Keep when randomizing', 'Lock this layer so Randomize and Mutate leave its settings untouched.');

      const seedBox = { seed: this.layerSeed };
      seedBinding = pane.addBinding(seedBox, 'seed', { label: 'Layer seed (0 = new each time)', min: 0, max: MAX_LAYER_SEED, step: 1 });
      seedBinding.on('change', (ev: { value: unknown }) => {
        this.layerSeed = Math.max(0, Math.min(MAX_LAYER_SEED, Math.round(Number(ev.value) || 0)));
      });
      this.attachHelp(seedBinding, 'Layer seed', 'Seed for "Randomize this layer" (0 picks a fresh random seed every click; non-zero repeats the exact result).');

      const monitor = typeof session.monitorOf === 'function' ? session.monitorOf(id) : undefined;
      const liveIdx = isLayerRendered(layer, this.selected, monitor)
        ? preset.layers.slice(0, this.selected).filter((l, idx) => isLayerRendered(l, idx, monitor)).length
        : -1;
      const opacityMeterKey = liveIdx >= 0 ? `${id}L${liveIdx}.opacity` : `${id}L_off_${this.selected}.opacity`;
      const opacityTargetKey = `${id}L_opacity_${this.selected}`;
      const applyLayerConfig = () => applyPresetToScene(preset, session.sceneOf(id));
      const opacityCtx = makeReactiveCtx(opacityTargetKey, applyLayerConfig);
      const layerTarget =
        layer.trails === undefined
          ? new Proxy(layer, {
              get(target, prop, receiver) {
                if (prop === 'trails' && target.trails === undefined) return TRAILS_SPEC.default;
                return Reflect.get(target, prop, receiver);
              },
            })
          : layer;
      layerCtrls = buildLayerControls(
        pane,
        layerTarget,
        preset,
        session.sceneOf(id),
        session,
        undefined,
        id,
        this.onHelper,
        () => this.refreshDirtyState(),
        {
          meterKey: opacityMeterKey,
          onMutate: (discrete) => opacityCtx.onReactiveMutate?.(discrete, applyLayerConfig),
          onDrawerToggle: opacityCtx.onDrawerToggle,
          registerHandle: opacityCtx.registerHandle,
          onRegisterTarget: (handle, element) => {
            opacityCtx.onRegisterTarget?.(opacityTargetKey, handle, [], element, applyLayerConfig);
          },
        },
      );

      const mon = { solo: session.isSolo(id, this.selected), mute: session.isMuted(id, this.selected) };
      soloBinding = pane.addBinding(mon, 'solo', { label: 'Solo (preview only)' });
      soloBinding.on('change', (ev: { value: unknown }) => {
        session.setSolo(id, this.selected, Boolean(ev.value));
        this.bind(id);
      });
      this.setShortCheckboxLabel(soloBinding, 'Solo', 'Solo (preview only)');
      this.attachHelp(soloBinding, 'Solo (preview only)', 'Temporarily isolate this layer in the preview without changing the saved preset.');

      muteBinding = pane.addBinding(mon, 'mute', { label: 'Mute (preview only)' });
      muteBinding.on('change', (ev: { value: unknown }) => {
        session.setMute(id, this.selected, Boolean(ev.value));
        this.bind(id);
      });
      this.setShortCheckboxLabel(muteBinding, 'Mute', 'Mute (preview only)');
      this.attachHelp(muteBinding, 'Mute (preview only)', 'Temporarily hide this layer in the preview without disabling it in the saved preset.');

      varyLayerBtn = pane.addButton({ title: 'Randomize this layer' });
      varyLayerBtn.on('click', () => this.varyLayer());
      attachIconOnlyButton(varyLayerBtn, 'shuffle', 'Randomize this layer', 'Randomize only the selected layer using Layer seed');
      this.attachHelp(varyLayerBtn, 'Randomize this layer', 'Randomize only the currently selected layer using the Layer seed above.');

      dupLayerBtn = pane.addButton({ title: 'Duplicate layer' });
      dupLayerBtn.on('click', () => {
        this.selected = session.duplicateLayer(id, this.selected);
        this.locked.clear();
        this.bind(id);
      });
      attachIconOnlyButton(dupLayerBtn, 'copy', 'Duplicate layer', 'Insert a copy of the selected layer immediately after it');
      this.attachHelp(dupLayerBtn, 'Duplicate layer', 'Insert a copy of the selected layer immediately after it.');

      moveUpBtn = pane.addButton({ title: 'Move layer up' });
      moveUpBtn.on('click', () => this.move(-1));
      attachIconOnlyButton(moveUpBtn, 'arrow-up', 'Move layer up', 'Move the selected layer earlier in render order');
      this.attachHelp(moveUpBtn, 'Move layer up', 'Move the selected layer earlier in the render order.');

      moveDownBtn = pane.addButton({ title: 'Move layer down' });
      moveDownBtn.on('click', () => this.move(1));
      attachIconOnlyButton(moveDownBtn, 'arrow-down', 'Move layer down', 'Move the selected layer later in render order');
      this.attachHelp(moveDownBtn, 'Move layer down', 'Move the selected layer later in the render order.');

      removeLayerBtn = pane.addButton({ title: 'Remove layer' });
      removeLayerBtn.on('click', () => {
        preset.layers.splice(this.selected, 1);
        session.shiftMonitorAfterRemove(id, this.selected);
        this.structure();
      });
      attachIconOnlyButton(removeLayerBtn, 'trash-2', 'Remove layer', 'Delete the selected layer from this preset');
      this.attachHelp(removeLayerBtn, 'Remove layer', 'Delete the selected layer from this preset.');
    }

    const typeHolder = { type: this.addType };
    const typeOptions = Object.fromEntries(Object.keys(LAYER_FACTORIES).map((t) => [formatLayerType(t), t]));
    const addLayerTypeBinding = pane.addBinding(typeHolder, 'type', { label: 'Add layer', options: typeOptions });
    addLayerTypeBinding.on('change', (ev) => {
      this.addType = String(ev.value);
    });
    addLayerTypeBinding?.element?.querySelector?.('select')?.setAttribute?.('aria-label', 'Add layer type');
    this.attachHelp(addLayerTypeBinding, 'Add layer', 'Choose the layer type to append when clicking "Add this layer".');
    const addLayerBtn = pane.addButton({ title: 'Add this layer' });
    addLayerBtn.on('click', () => {
      preset.layers.push(defaultLayer(this.addType));
      this.selected = preset.layers.length - 1;
      this.structure();
    });
    attachIconOnlyButton(addLayerBtn, 'plus', 'Add this layer', 'Append a new layer of the chosen type to the stack');
    this.attachHelp(addLayerBtn, 'Add this layer', 'Append a new layer of the chosen type to the end of the stack.');

    if (doc) {
      const layerCard = doc.createElement('div');
      layerCard.className = 'studio-card studio-layer-card';
      const anchorTarget = layerSelectBinding?.element ?? addLayerTypeBinding?.element;
      if (anchorTarget && typeof anchorTarget.before === 'function') {
        anchorTarget.before(layerCard);
      } else {
        this.body.append(layerCard);
      }

      if (preset.layers.length > 0 && layerSelectBinding && dupLayerBtn && moveUpBtn && moveDownBtn && removeLayerBtn && layerOnBinding && layerCtrls && soloBinding && muteBinding && lockBinding && seedBinding) {
        const layerHeaderRow = doc.createElement('div');
        layerHeaderRow.className = 'studio-inline-action-row studio-layer-header-row';
        const moveGroup = this.createBtnGroup(doc, [moveUpBtn.element, moveDownBtn.element]);
        for (const el of [layerSelectBinding.element, dupLayerBtn.element, removeLayerBtn.element]) {
          (el as any)?.remove?.();
        }
        layerHeaderRow.append(layerSelectBinding.element, dupLayerBtn.element, moveGroup, removeLayerBtn.element);
        this.tagSection('layers', layerSelectBinding);

        const toggleGridPrimary = doc.createElement('div');
        toggleGridPrimary.className = 'studio-toggle-grid';
        (layerOnBinding.element as any)?.remove?.();
        (layerCtrls.trailsBinding.element as any)?.remove?.();
        toggleGridPrimary.append(layerOnBinding.element, layerCtrls.trailsBinding.element);

        (layerCtrls.opacityBinding.element as any)?.remove?.();
        (layerCtrls.blendBinding.element as any)?.remove?.();

        const toggleGridSecondary = doc.createElement('div');
        toggleGridSecondary.className = 'studio-toggle-grid';
        (soloBinding.element as any)?.remove?.();
        (muteBinding.element as any)?.remove?.();
        toggleGridSecondary.append(soloBinding.element, muteBinding.element);

        const moreDetails = doc.createElement('details');
        moreDetails.className = 'studio-layer-more';
        const moreSummary = doc.createElement('summary');
        moreSummary.className = 'studio-layer-more__summary';
        moreSummary.textContent = 'Layer options';
        const moreBody = doc.createElement('div');
        moreBody.className = 'studio-layer-more__body';
        (lockBinding.element as any)?.remove?.();
        (seedBinding.element as any)?.remove?.();
        moreBody.append(lockBinding.element, seedBinding.element);
        moreDetails.append(moreSummary, moreBody);

        layerCard.append(
          layerHeaderRow,
          toggleGridPrimary,
          layerCtrls.opacityBinding.element,
          layerCtrls.blendBinding.element,
          toggleGridSecondary,
          moreDetails,
        );
      }

      const addLayerRow = doc.createElement('div');
      addLayerRow.className = 'studio-inline-action-row studio-add-layer-row';
      (addLayerTypeBinding.element as any)?.remove?.();
      (addLayerBtn.element as any)?.remove?.();
      if (varyLayerBtn) {
        (varyLayerBtn.element as any)?.remove?.();
        addLayerRow.append(addLayerTypeBinding.element, addLayerBtn.element, varyLayerBtn.element);
      } else {
        addLayerRow.append(addLayerTypeBinding.element, addLayerBtn.element);
      }
      layerCard.append(addLayerRow);
      this.tagSection('layers', layerCard);
    } else {
      if (layerSelectBinding) this.tagSection('layers', layerSelectBinding);
      if (layerOnBinding) this.tagSection('layers', layerOnBinding);
      if (lockBinding) this.tagSection('layers', lockBinding);
      if (seedBinding) this.tagSection('layers', seedBinding);
      if (layerCtrls) {
        this.tagSection('layers', layerCtrls.opacityBinding);
        this.tagSection('layers', layerCtrls.blendBinding);
        this.tagSection('layers', layerCtrls.trailsBinding);
      }
      if (soloBinding) this.tagSection('layers', soloBinding);
      if (muteBinding) this.tagSection('layers', muteBinding);
      for (const btn of [varyLayerBtn, dupLayerBtn, moveUpBtn, moveDownBtn, removeLayerBtn]) {
        if (btn) this.tagSection('layers', btn);
      }
      this.tagSection('layers', addLayerTypeBinding);
      this.tagSection('layers', addLayerBtn);
    }

    // Per-layer collapsible effect folders
    let live = 0;
    for (let i = 0; i < preset.layers.length; i++) {
      const layerEntry = preset.layers[i]!;
      const monitorState = typeof session.monitorOf === 'function' ? session.monitorOf(id) : undefined;
      if (!isLayerRendered(layerEntry, i, monitorState)) continue;
      const k = live++;
      const title = formatLayerTitle(layerEntry, i);
      const applyLayer = () => {
        const current = session.sceneOf(id).layers[k];
        if (current) applyValues(current, valuesOf(layerEntry.params));
      };
      const layerFolders = this.bindSection(
        pane,
        title,
        LAYER_SPECS[layerEntry.type] ?? [],
        layerEntry.params,
        applyLayer,
        { section: 'layer', layerIndex: i },
        makeReactiveCtx(`${id}L${k}`, applyLayer),
      );
      if (layerFolders[0]) this.tagSection('layers', layerFolders[0]);
    }

    // --- Section 2: Look (Feedback & Post, Warp Field, Vary & Mashup) --------------
    const postNames = new Set(SCHEMAS.post.map((s) => s.name));
    const applyFeedbackPost = () => {
      session.sceneOf(id).setFeedback(valuesOf(preset.feedback));
      session.refreshPost(id);
    };
    const feedbackFolders = this.bindSection(
      pane,
      'Feedback and post',
      layoutFeedbackPost(SCHEMAS.feedback, SCHEMAS.post),
      mergeSettings(preset.feedback, preset.post, postNames),
      applyFeedbackPost,
      { section: 'feedbackPost', layerIndex: null },
      makeReactiveCtx((name) => (postNames.has(name) ? `${id}P` : `${id}F`), applyFeedbackPost),
    );
    if (feedbackFolders[0]) this.tagSection('look', feedbackFolders[0]);

    this.bindWarpEditor(pane, id, preset, (applyWarp) => makeReactiveCtx(`${id}W${this.warpIndex}`, applyWarp));

    if (!doc) {
      const varySep = pane.addBlade({ view: 'separator' });
      this.tagSection('look', varySep);
    }
    const randomBtn = pane.addButton({ title: 'Randomize (within safe ranges)' });
    randomBtn.on('click', () => this.vary('random'));
    attachIconAndLabelButton(randomBtn, 'shuffle', 'Random', 'Randomize', 'Randomize (within safe ranges)');
    this.attachHelp(randomBtn, 'Randomize', 'Randomize all unlocked layers, feedback, and post settings within safe visual ranges.');
    this.tagSection('look', randomBtn);
    const mutateBtn = pane.addButton({ title: 'Mutate (±10%)' });
    mutateBtn.on('click', () => this.vary('mutate'));
    attachIconAndLabelButton(mutateBtn, 'sparkles', '±10%', 'Mutate (±10%)', 'Mutate (±10%)');
    this.attachHelp(mutateBtn, 'Mutate (±10%)', 'Nudge all unlocked layers, feedback, and post settings slightly (±10%) for subtle variations.');
    this.tagSection('look', mutateBtn);

    const mashupOptions = this.mashupOptions();
    const mashupIds = Object.values(mashupOptions);
    let lookFromBinding: any = null;
    let mashupBtn: ButtonApi | null = null;
    if (mashupIds.length > 0) {
      if (!mashupIds.includes(this.mashupFrom)) this.mashupFrom = mashupIds[0]!;
      const holder = { from: this.mashupFrom };
      lookFromBinding = pane.addBinding(holder, 'from', { label: 'Look from', options: mashupOptions });
      lookFromBinding.on('change', (ev: { value: unknown }) => {
        this.mashupFrom = String(ev.value);
      });
      this.attachHelp(lookFromBinding, 'Look from', 'Choose another preset whose Feedback, Post, Warp, and Reactions look you want to borrow.');
      this.tagSection('look', lookFromBinding);
      mashupBtn = pane.addButton({ title: 'Mashup: use that look on these layers' });
      mashupBtn.on('click', () => this.mashup());
      attachIconOnlyButton(mashupBtn, 'move-vertical', 'Apply mashup look', 'Mashup: use that look on these layers');
      this.attachHelp(mashupBtn, 'Mashup', 'Copy the chosen preset’s Feedback, Post, Warp, and Reactions onto your current layers.');
      this.tagSection('look', mashupBtn);
    }

    if (doc) {
      const varyHeader = doc.createElement('div');
      varyHeader.className = 'studio-vary-header';
      if (randomBtn.element && typeof (randomBtn.element as any).before === 'function') {
        (randomBtn.element as any).before(varyHeader);
      }
      const varyTitle = doc.createElement('span');
      varyTitle.className = 'studio-card-title';
      varyTitle.textContent = 'Vary & Mashup';
      const varyActions = doc.createElement('div');
      varyActions.className = 'studio-vary-actions';
      (randomBtn.element as any)?.remove?.();
      (mutateBtn.element as any)?.remove?.();
      varyActions.append(randomBtn.element, mutateBtn.element);
      varyHeader.append(varyTitle, varyActions);

      let mashupRow: HTMLElement | null = null;
      if (lookFromBinding && mashupBtn) {
        mashupRow = doc.createElement('div');
        mashupRow.className = 'studio-inline-action-row studio-mashup-row';
        (lookFromBinding.element as any)?.remove?.();
        (mashupBtn.element as any)?.remove?.();
        mashupRow.append(lookFromBinding.element, mashupBtn.element);
      }

      this.wrapInCard(doc, 'look', 'studio-vary-card', [
        varyHeader,
        mashupRow,
      ]);
    }

    // --- Section 3: React (Active Links, Audio Links & Morphs, Reactions, Global Director) ---
    this.bindActiveLinksOverview(pane, id, preset);
    const audioLinksFolder = pane.addFolder({ title: 'Audio Links & Morphs', expanded: true });
    this.sectionFolders.push(audioLinksFolder);
    this.tagSection('react', audioLinksFolder);
    const linkRes = this.bindLinkEditor(pane, id, preset);
    const morphRes = this.bindMorphEditor(pane, id, preset);
    if (morphRes.addBtn) {
      attachIconAndLabelButton(
        morphRes.addBtn,
        null,
        'Add morph',
        'Add morph (swing to a second value)',
        'Add morph (swing to a second value)',
      );
    }
    if (doc) {
      if (linkRes.addBtn && morphRes.addBtn) {
        const pairRow = doc.createElement('div');
        pairRow.className = 'studio-action-pair';
        (linkRes.addBtn.element as any)?.remove?.();
        (morphRes.addBtn.element as any)?.remove?.();
        pairRow.append(linkRes.addBtn.element, morphRes.addBtn.element);
        this.mountInFolder(audioLinksFolder, [
          ...linkRes.els.filter((el) => el !== linkRes.addBtn!.element),
          pairRow,
        ]);
      } else {
        this.mountInFolder(audioLinksFolder, [...linkRes.els, ...morphRes.els]);
      }
    }
    this.bindReactionEditor(pane, id, preset);

    const dirFolder = pane.addFolder({ title: 'Global Director', expanded: false });
    this.sectionFolders.push(dirFolder);
    this.tagSection('react', dirFolder);
    const dirControls = buildGlobalDirectorControls(dirFolder, undefined, this.onHelper);
    this.directorUnsubscribe = dirControls.unsubscribe;
    // Per-preset: false applies this preset's own camera or color profile on load (Slice 15.7).
    const profileFlags = {
      useGlobalCamera: preset.directorProfile?.useGlobalCamera !== false,
      useGlobalColour: preset.directorProfile?.useGlobalColour !== false,
    };
    const setProfileFlag = (key: 'useGlobalCamera' | 'useGlobalColour', value: boolean) => {
      if (!preset.directorProfile) {
        const g = getGlobalDirector().getSettings();
        preset.directorProfile = { cameraMode: g.cameraMode, colorMood: g.colorMood, colorIntensity: g.colorIntensity };
      }
      preset.directorProfile[key] = value;
      commitEdit();
    };
    const useGlobalCamBinding = dirFolder.addBinding(profileFlags, 'useGlobalCamera', { label: 'Use global camera' });
    useGlobalCamBinding.on('change', (ev: { value: unknown }) => setProfileFlag('useGlobalCamera', Boolean(ev.value)));
    this.attachHelp(useGlobalCamBinding, 'Use global camera', 'When on, Global Director controls camera motion; turn off to keep this preset’s own camera profile.');
    const useGlobalColBinding = dirFolder.addBinding(profileFlags, 'useGlobalColour', { label: 'Use global color' });
    useGlobalColBinding.on('change', (ev: { value: unknown }) => setProfileFlag('useGlobalColour', Boolean(ev.value)));
    this.attachHelp(useGlobalColBinding, 'Use global color', 'When on, Global Director applies its color mood; turn off to keep this preset’s own palette.');

    // --- Section 4: Preset (Actions, Details & Folders, Import & Export, Footer) --
    // 1. Top Row: Primary Preset Actions
    const presetActionEls: HTMLElement[] = [];
    const dirtyNow = typeof session.isDirty === 'function' ? Boolean(session.isDirty(id)) : false;
    const addPresetActionBtn = <T extends ButtonApi>(
      btn: T,
      icon: StudioIconName,
      label: string,
      description: string,
      tooltip?: string,
      visibleLabel?: string,
    ): T => {
      if (visibleLabel !== undefined) {
        attachIconAndLabelButton(btn, icon, visibleLabel, label, tooltip ?? label);
      } else {
        attachIconOnlyButton(btn, icon, label, tooltip ?? label);
      }
      this.attachHelp(btn, label, description);
      presetActionEls.push(btn.element);
      return btn;
    };

    if (entry.builtin) {
      if (!isAdmin) {
        const roSaveBtn = addPresetActionBtn(
          pane.addButton({ title: 'Save (built-in, read-only)' }),
          'save',
          'Save (built-in, read-only)',
          'Built-in presets are read-only. Use "Save as…" to keep an editable copy.',
          'Built-in presets are read-only. Use "Save as…" to keep an editable copy.',
          'Save',
        );
        roSaveBtn.element.classList?.add?.('studio-preset-save-btn');
        roSaveBtn.on('click', () => {
          showToast('Built-in presets are read-only. Use "Save as…" to keep a copy.');
        });
      } else {
        const saveTitle = this.formatSaveTitle(id, true);
        const saveSysBtn = addPresetActionBtn(
          pane.addButton({ title: saveTitle }),
          'crown',
          'Save System Preset',
          'Overwrite this built-in system preset with your current edits.',
          saveTitle,
          dirtyNow ? 'Save System *' : 'Save System',
        );
        saveSysBtn.element.classList?.add?.('studio-preset-save-btn');
        this.saveBtn = saveSysBtn;
        saveSysBtn.on('click', () => {
          this.runAdmin(() => {
            if (typeof session.saveSystemPreset === 'function') {
              saveSystemPresetAction(session, id);
            } else {
              session.save(id);
              showToast('System preset saved locally (remote sync offline)');
            }
          });
        });
      }
    } else {
      const saveTitle = this.formatSaveTitle(id, false);
      const saveUserBtn = addPresetActionBtn(
        pane.addButton({ title: saveTitle }),
        'save',
        'Save',
        'Save changes to this user preset in your browser library.',
        saveTitle,
        saveTitle,
      );
      saveUserBtn.element.classList?.add?.('studio-preset-save-btn');
      this.saveBtn = saveUserBtn;
      saveUserBtn.on('click', () => this.run(() => session.save(id), 'Saved'));
    }

    const saveAsBtn = addPresetActionBtn(
      pane.addButton({ title: 'Save as…' }),
      'file-plus',
      'Save as…',
      'Save the current settings as a new user preset under a new name.',
    );
    saveAsBtn.on('click', () => this.openSaveAsField(id, `${preset.name} copy`));

    const duplicatePresetBtn = addPresetActionBtn(
      pane.addButton({ title: 'Duplicate' }),
      'copy',
      'Duplicate',
      'Make a copy of this preset and switch to it.',
    );
    duplicatePresetBtn.on('click', () =>
      this.run(() => this.opts.switchTo(session.saveAs(id, `${preset.name} copy`)), 'Duplicated'),
    );

    const recaptureBtn = addPresetActionBtn(
      pane.addButton({ title: 'Recapture preview' }),
      'camera',
      'Recapture preview',
      'Capture a fresh preview screenshot of the live canvas for this preset.',
      'Capture a fresh 596×216 preview screenshot from the live canvas',
    );
    recaptureBtn.on('click', () => {
      if (requestThumbnailRecapture(id)) {
        showToast('Preview screenshot recaptured.', { durationMs: 1800 });
      } else {
        showToast('Open the main canvas window to recapture previews.', { durationMs: 2200 });
      }
    });

    const undo = addPresetActionBtn(
      pane.addButton({ title: 'Undo' }),
      'undo-2',
      'Undo',
      'Revert the most recent edit to this preset.',
    );
    this.undoBtn = undo;
    undo.disabled = !session.canUndo(id);
    undo.on('click', () => this.run(() => {
      session.undo(id);
    }, 'Undone'));

    const redo = addPresetActionBtn(
      pane.addButton({ title: 'Redo' }),
      'redo-2',
      'Redo',
      'Reapply the most recently undone edit to this preset.',
    );
    this.redoBtn = redo;
    redo.disabled = !session.canRedo(id);
    redo.on('click', () => this.run(() => {
      session.redo(id);
    }, 'Redone'));

    let delPresetBtn: ButtonApi | null = null;
    if (!entry.builtin || isAdmin) {
      const del = addPresetActionBtn(
        pane.addButton({ title: DELETE_LABEL }),
        'trash-2',
        'Delete',
        'Remove this preset (tap twice within 3 seconds to confirm).',
      );
      this.deleteBtn = del;
      delPresetBtn = del;
      del.on('click', () => this.onDeleteTap(del, id));
    }

    let promotePresetBtn: ButtonApi | null = null;
    if (!entry.builtin && isAdmin) {
      const promoteBtn = addPresetActionBtn(
        pane.addButton({ title: 'Promote to System Preset' }),
        'crown',
        'Promote to System Preset',
        'Promote this user preset into a built-in system preset.',
      );
      promotePresetBtn = promoteBtn;
      promoteBtn.on('click', () => this.handlePromoteUserPreset(id));
    }

    if (doc) {
      const presetRow = doc.createElement('div');
      presetRow.className = 'studio-icon-toolbar studio-preset-actions';
      presetRow.setAttribute('role', 'toolbar');
      presetRow.setAttribute('aria-label', 'Preset actions');
      const saveEl = presetActionEls[0]!;
      if (saveEl && typeof (saveEl as any).before === 'function') {
        (saveEl as any).before(presetRow);
      }
      const undoRedoGroup = this.createBtnGroup(doc, [undo.element, redo.element]);
      for (const el of [saveEl, saveAsBtn.element, duplicatePresetBtn.element, recaptureBtn.element, delPresetBtn?.element, promotePresetBtn?.element]) {
        (el as any)?.remove?.();
      }
      presetRow.append(
        saveEl,
        saveAsBtn.element,
        duplicatePresetBtn.element,
        recaptureBtn.element,
        undoRedoGroup,
        ...(delPresetBtn ? [delPresetBtn.element] : []),
        ...(promotePresetBtn ? [promotePresetBtn.element] : []),
      );
      this.wrapInCard(doc, 'preset', 'studio-preset-actions-card', [presetRow]);
    } else {
      for (const el of presetActionEls) this.tagSection('preset', el);
    }

    // 2. Collapsible Folder 1: Preset details & folders (open by default)
    const presetDetailsFolder = pane.addFolder({ title: 'Preset details & folders', expanded: true });
    this.sectionFolders.push(presetDetailsFolder);
    this.tagSection('preset', presetDetailsFolder);

    let categoryBinding: any = null;
    let readonlyHintEl: HTMLElement | null = null;
    let subfolderBinding: any = null;
    if (entry.builtin && isAdmin) {
      const currentSubfolder = (typeof session.getSystemPresetSubfolder === 'function'
        ? session.getSystemPresetSubfolder(id)
        : entry.subfolder) ?? getSystemSubfolder(id) ?? 'classics';
      const subfolderHolder = { subfolder: currentSubfolder };
      subfolderBinding = pane.addBinding(subfolderHolder, 'subfolder', {
        label: 'Subfolder',
        options: SYSTEM_SUBFOLDER_OPTIONS,
      });
      const onSelectSubfolder = (chosenSubfolder: string) => {
        const normalized: SystemSubfolder =
          chosenSubfolder === 'showcase' || chosenSubfolder === 'flagship' || chosenSubfolder === 'classics'
            ? chosenSubfolder
            : 'classics';
        if (typeof session.setSystemPresetSubfolder === 'function') {
          setSystemPresetSubfolderAction(session, id, normalized);
        } else {
          entry.subfolder = normalized;
          showToast(`Moved to ${SYSTEM_SUBFOLDER_LABELS[normalized] ?? normalized} locally (remote sync offline)`);
        }
        this.refreshPresetDropdown();
        this.bind(id);
      };
      subfolderBinding.on('change', (ev: { value: unknown }) => onSelectSubfolder(String(ev.value)));
      const subfolderSelectEl = subfolderBinding?.element?.querySelector?.('select') as HTMLSelectElement | null;
      if (subfolderSelectEl) {
        subfolderSelectEl.addEventListener?.('change', () => onSelectSubfolder(subfolderSelectEl.value));
      }
      this.attachHelp(subfolderBinding, 'Subfolder', 'Moves this system preset between Showcase, Flagship, and Classics folders.');
      this.tagSection('preset', subfolderBinding);
    }

    const nameBinding = pane.addBinding(preset as unknown as Record<string, unknown>, 'name', {
      label: 'Name',
      readonly: entry.builtin && !isAdmin,
    });
    if (entry.builtin && !isAdmin) {
      if (nameBinding?.element) {
        const input = nameBinding.element.querySelector?.('input') as HTMLInputElement | null;
        if (input) {
          input.disabled = true;
          input.readOnly = true;
        }
      }
    } else {
      nameBinding.on('change', () => {
        commitEdit();
        if (entry.builtin && isAdmin) {
          this.refreshPresetDropdown();
        }
      });
    }
    this.attachHelp(
      nameBinding,
      'Name',
      entry.builtin && !isAdmin
        ? 'Display name of this built-in preset (read-only unless signed in as admin).'
        : 'Display name shown in the preset selector and on-screen display.',
    );
    this.tagSection('preset', nameBinding);

    // Folder controls for user presets (Slice 10.4): inline beside Folder selector
    let folderBinding: any = null;
    let folderRowEl: HTMLElement | null = null;
    if (!entry.builtin) {
      const currentFolderId = (typeof session.getPresetFolder === 'function' ? session.getPresetFolder(id) : entry.folderId) ?? '';
      const folderOptions: Record<string, string> = {
        '(Unfiled)': '',
      };
      const userFolders: readonly UserPresetFolder[] = typeof session.getFolders === 'function' ? session.getFolders() : [];
      for (const f of userFolders) {
        folderOptions[f.name] = f.id;
      }
      folderOptions['+ New Folder…'] = '__new_folder__';

      const folderHolder = { folder: currentFolderId };
      folderBinding = pane.addBinding(folderHolder, 'folder', {
        label: 'Folder',
        options: folderOptions,
      });

      const onSelectFolder = (chosenFolder: string) => {
        if (chosenFolder === '__new_folder__') {
          this.handleNewFolder(id);
        } else if (!chosenFolder) {
          if (typeof session.setPresetFolder === 'function') {
            session.setPresetFolder(id, undefined);
          } else {
            entry.folderId = undefined;
          }
          showToast('Preset unfiled');
          this.bind(id);
        } else {
          if (typeof session.setPresetFolder === 'function') {
            session.setPresetFolder(id, chosenFolder);
          } else {
            entry.folderId = chosenFolder;
          }
          const f = userFolders.find((x) => x.id === chosenFolder);
          showToast(`Moved to ${f ? f.name : 'folder'}`);
          this.bind(id);
        }
      };
      folderBinding.on('change', (ev: { value: unknown }) => onSelectFolder(String(ev.value)));
      const folderSelectEl = folderBinding?.element?.querySelector?.('select') as HTMLSelectElement | null;
      if (folderSelectEl) {
        folderSelectEl.addEventListener?.('change', () => onSelectFolder(folderSelectEl.value));
      }
      this.attachHelp(folderBinding, 'Folder', 'Organize this user preset into a folder or move it back to Unfiled.');
      this.tagSection('preset', folderBinding);

      const folderBtnElements: HTMLElement[] = [];
      const addFolderBtn = (
        title: string,
        icon: 'folder-plus' | 'pencil' | 'trash-2',
        description: string,
        onClick: () => void,
      ) => {
        const btn = pane.addButton({ title });
        btn.on('click', onClick);
        attachIconOnlyButton(btn, icon, title, description);
        this.attachHelp(btn, title, description);
        folderBtnElements.push(btn.element);
        return btn;
      };

      addFolderBtn('Add folder', 'folder-plus', 'Create a new folder and move this preset into it.', () => this.handleNewFolder(id));
      if (currentFolderId) {
        addFolderBtn('Rename folder', 'pencil', 'Rename the currently selected user preset folder.', () => this.handleRenameFolder(id, currentFolderId));
        addFolderBtn('Delete folder', 'trash-2', 'Delete the current folder (presets inside are moved to Unfiled).', () => this.handleDeleteFolder(id, currentFolderId));
      }

      if (folderBtnElements.length > 0 && doc) {
        const folderRow = doc.createElement('div');
        folderRow.className = 'studio-inline-action-row studio-folder-row';
        const folderGroup = this.createBtnGroup(doc, folderBtnElements, 'studio-folder-actions');
        (folderBinding.element as any)?.remove?.();
        folderRow.append(folderBinding.element, folderGroup);
        folderRowEl = folderRow;
        this.tagSection('preset', folderRow);
      } else {
        for (const el of folderBtnElements) this.tagSection('preset', el);
      }
    }

    // Tags for the auto-cycle (T2): internal tag key stays "favourite" for preset storage compatibility.
    const tagHolder = { favourite: preset.tags.includes('favourite'), skip: preset.tags.includes('skip') };
    const setTag = (tag: string, on: boolean) => {
      const currentTags = preset.tags.filter((t) => t !== tag);
      if (on) currentTags.push(tag);
      if (typeof session.setPresetTags === 'function') {
        session.setPresetTags(id, currentTags);
      } else {
        preset.tags = currentTags;
        commitEdit();
      }
    };
    const favBinding = pane.addBinding(tagHolder, 'favourite', { label: 'Favorite' });
    favBinding.on('change', (ev) => setTag('favourite', Boolean(ev.value)));
    this.attachHelp(favBinding, 'Favorite', 'Mark this preset as a favorite. It shows a filled star in the preset browser.');
    this.tagSection('preset', favBinding);

    const skipBinding = pane.addBinding(tagHolder, 'skip', { label: 'Skip in auto-cycle' });
    skipBinding.on('change', (ev) => setTag('skip', Boolean(ev.value)));
    this.attachHelp(skipBinding, 'Skip in auto-cycle', 'Exclude this preset from automatic cycling while keeping it selectable manually.');
    this.tagSection('preset', skipBinding);

    // Transition into this preset (T1): style and time.
    const transStyleBinding = pane.addBinding(preset.transition as unknown as Record<string, unknown>, 'style', {
      label: 'Transition style',
      options: Object.fromEntries(TRANSITION_STYLES.map((t) => [TRANSITION_STYLE_LABELS[t] ?? formatEnumOptionLabel(t), t])),
    });
    transStyleBinding.on('change', commitEdit);
    attachControlHelper(transStyleBinding, { ...STYLE_SPEC, label: 'Transition style' }, this.onHelper);
    this.tagSection('preset', transStyleBinding);

    const transSecBinding = pane.addBinding(preset.transition as unknown as Record<string, unknown>, 'seconds', { label: 'Transition seconds', min: 0.3, max: 10, step: 0.05 });
    transSecBinding.on('change', commitEdit);
    attachControlHelper(transSecBinding, { ...SECONDS_SPEC, label: 'Transition seconds' }, this.onHelper);
    this.tagSection('preset', transSecBinding);

    // Optional per-preset blend time override (slice 26.5)
    const initialBlend = clampBlendSec(preset.blendSec);
    const blendHolder = {
      customBlend: initialBlend !== undefined,
      blendSec: initialBlend ?? clampBlendSec(preset.transition.seconds) ?? 1.2,
    };
    const customBlendBinding = pane.addBinding(blendHolder, 'customBlend', { label: 'Custom blend time' });
    const blendSecBinding = pane.addBinding(blendHolder, 'blendSec', {
      label: 'Blend time (s)',
      min: PRESET_BLEND_MIN_SEC,
      max: PRESET_BLEND_MAX_SEC,
      step: 0.05,
    });
    blendSecBinding.hidden = !blendHolder.customBlend;
    customBlendBinding.on('change', (ev) => {
      const enabled = Boolean(ev.value);
      blendHolder.customBlend = enabled;
      blendSecBinding.hidden = !enabled;
      if (!enabled) {
        preset.blendSec = undefined;
      } else {
        const clamped = clampBlendSec(blendHolder.blendSec) ?? clampBlendSec(preset.transition.seconds) ?? 1.2;
        blendHolder.blendSec = clamped;
        preset.blendSec = clamped;
        blendSecBinding.refresh();
      }
      commitEdit();
    });
    blendSecBinding.on('change', (ev) => {
      if (!blendHolder.customBlend) return;
      const clamped = clampBlendSec(Number(ev.value));
      if (clamped !== undefined) {
        blendHolder.blendSec = clamped;
        preset.blendSec = clamped;
      }
      commitEdit();
    });
    attachControlHelper(
      customBlendBinding,
      {
        label: 'Custom blend time',
        description: 'Use your own fade time for switching into this preset instead of the usual fade. 0 s cuts instantly.',
      },
      this.onHelper,
    );
    attachControlHelper(blendSecBinding, { ...BLEND_SECONDS_SPEC, label: 'Blend time (s)' }, this.onHelper);
    this.tagSection('preset', customBlendBinding);
    this.tagSection('preset', blendSecBinding, () => !blendSecBinding.hidden);

    // Display time (slice 23.3)
    const displayHolder = { displaySec: preset.displaySec ?? 0 };
    const displayBinding = pane.addBinding(displayHolder, 'displaySec', { label: 'Display time (s, 0 = auto-cycle timer)', min: 0, max: PRESET_DISPLAY_MAX_SEC, step: 1 });
    displayBinding.on('change', (ev) => {
      const value = Number(ev.value);
      const clamped = clampDisplaySec(value);
      if (value < PRESET_DISPLAY_MIN_SEC || clamped === undefined) delete preset.displaySec;
      else preset.displaySec = clamped;
      commitEdit();
    });
    this.attachHelp(displayBinding, 'Display time', 'How long this preset stays on screen in Timer mode (5–300 s; 0 uses the global timer).');
    this.tagSection('preset', displayBinding);

    // Compact read-only indicator at bottom of Preset details & folders for built-in presets
    if (entry.builtin && !isAdmin) {
      const subfolder = (typeof session.getSystemPresetSubfolder === 'function'
        ? session.getSystemPresetSubfolder(id)
        : entry.subfolder) ?? getSystemSubfolder(id) ?? 'classics';
      const subfolderLabel = SYSTEM_SUBFOLDER_LABELS[subfolder] ?? 'Built-in';
      const categoryText = `System Preset (Read-Only) · ${subfolderLabel}`;
      const categoryHolder = { category: categoryText };
      categoryBinding = pane.addBinding(categoryHolder, 'category', {
        label: 'Category',
        readonly: true,
      });
      if (categoryBinding?.element) {
        categoryBinding.element.classList?.add('studio-category-indicator');
        categoryBinding.element.setAttribute?.('data-category', categoryText);
      }
      this.attachHelp(categoryBinding, 'Category', 'Shows the built-in category and read-only status of this system preset.');
      this.tagSection('preset', categoryBinding);
      const hintDoc = this.getDoc();
      if (hintDoc) {
        const hint = hintDoc.createElement('div');
        hint.className = 'studio-readonly-hint';
        hint.setAttribute('role', 'status');
        hint.textContent =
          'Built-in presets are read-only. Slider edits preview live; Favorite and Skip choices save locally. Use Save as… to keep your own editable copy.';
        readonlyHintEl = hint;
        this.tagSection('preset', hint);
      }
    }

    if (doc) {
      this.setShortCheckboxLabel(skipBinding, 'Skip cycle', 'Skip in auto-cycle');
      const presetTagGrid = doc.createElement('div');
      presetTagGrid.className = 'studio-toggle-grid';
      (favBinding.element as any)?.remove?.();
      (skipBinding.element as any)?.remove?.();
      presetTagGrid.append(favBinding.element, skipBinding.element);
      this.tagSection('preset', presetTagGrid);

      this.mountInFolder(presetDetailsFolder, [
        subfolderBinding?.element,
        nameBinding.element,
        folderRowEl,
        presetTagGrid,
        transStyleBinding.element,
        transSecBinding.element,
        customBlendBinding.element,
        blendSecBinding.element,
        displayBinding.element,
        categoryBinding?.element,
        readonlyHintEl,
      ]);
    }

    // 3. Collapsible Folder 2: Import & export (open by default)
    const ioFolder = pane.addFolder({ title: 'Import & export', expanded: true });
    this.sectionFolders.push(ioFolder);
    this.tagSection('preset', ioFolder);

    const exportJsonBtn = pane.addButton({ title: 'Export .json' });
    attachIconAndLabelButton(exportJsonBtn, 'download', 'JSON', 'Export preset JSON', 'Export .json');
    this.attachHelp(exportJsonBtn, 'Export .json', 'Download this preset as a portable JSON file.');
    exportJsonBtn.on('click', () => this.exportFile(id));
    this.tagSection('preset', exportJsonBtn);

    const importJsonBtn = pane.addButton({ title: 'Import .json…' });
    attachIconAndLabelButton(importJsonBtn, 'upload', 'JSON', 'Import preset JSON', 'Import .json…');
    this.attachHelp(importJsonBtn, 'Import .json…', 'Load a preset, palette or look from a .json file.');
    importJsonBtn.on('click', () => this.importFile());
    this.tagSection('preset', importJsonBtn);

    const exportLibBtn = pane.addButton({ title: 'Export library' });
    attachIconAndLabelButton(exportLibBtn, 'folder-down', 'Lib', 'Export entire library', 'Export library');
    this.attachHelp(exportLibBtn, 'Export library', 'Download all user presets, folders, favorites, and tags in a single backup file.');
    exportLibBtn.on('click', () => exportLibraryFile(session));
    this.tagSection('preset', exportLibBtn);

    const importLibBtn = pane.addButton({ title: 'Import library…' });
    attachIconAndLabelButton(importLibBtn, 'folder-up', 'Lib', 'Import library', 'Import library…');
    this.attachHelp(importLibBtn, 'Import library…', 'Restore or merge presets and folders from a previously exported library file.');
    importLibBtn.on('click', () =>
      importLibraryFromPicker(session, () => {
        this.refreshPresetDropdown();
        this.bind(id);
      }),
    );
    this.tagSection('preset', importLibBtn);

    if (doc) {
      const jsonGroup = this.createBtnGroup(doc, [exportJsonBtn.element, importJsonBtn.element]);
      const libGroup = this.createBtnGroup(doc, [exportLibBtn.element, importLibBtn.element]);
      const ioRow = doc.createElement('div');
      ioRow.className = 'studio-io-actions';
      ioRow.setAttribute('role', 'toolbar');
      ioRow.setAttribute('aria-label', 'Import and export');
      ioRow.append(jsonGroup, libGroup);
      this.tagSection('preset', ioRow);
      this.mountInFolder(ioFolder, [ioRow]);
    }

    // 4. Compact Bottom Footer Row: frame time on left + [👑 Admin] on right
    if (!doc) {
      const diagSep = pane.addBlade({ view: 'separator' });
      this.tagSection('preset', diagSep);
    }
    this.monitor.ms = this.opts.frameMs?.() ?? 0;
    const frameTimeBinding = pane.addBinding(this.monitor, 'ms', {
      label: `Frame time ms (60 fps ≤ ${FRAME_BUDGET_MS})`,
      readonly: true,
      format: (v: number) => `${v.toFixed(1)} ms`,
    });
    this.frameTimeBinding = frameTimeBinding;
    this.attachHelp(frameTimeBinding, 'Frame time', `How long each frame takes to draw, in milliseconds. At or below ${FRAME_BUDGET_MS} ms keeps 60 frames per second.`);
    this.tagSection('preset', frameTimeBinding);

    if (!doc) {
      const adminSep = pane.addBlade({ view: 'separator' });
      this.tagSection('preset', adminSep);
    }
    const adminActionTitle = getAdminActionLabel(isAdmin);
    const adminBtn = pane.addButton({ title: adminActionTitle });
    attachIconAndLabelButton(adminBtn, 'crown', isAdmin ? 'Exit Admin' : 'Admin', adminActionTitle, adminActionTitle);
    if (isAdmin) {
      adminBtn.element.classList?.add?.('studio-admin-active');
    }
    adminBtn.on('click', () => {
      if (this.isAdmin()) {
        adminLogout(this.adminGateway);
      } else {
        void this.handleAdminLogin();
      }
    });
    this.attachHelp(
      adminBtn,
      adminActionTitle,
      isAdmin
        ? 'Sign out of Administrator Mode and return to standard user permissions.'
        : 'Sign in as an administrator to edit or promote built-in system presets.',
    );
    this.tagSection('preset', adminBtn);

    if (doc) {
      const footerRow = doc.createElement('div');
      footerRow.className = 'studio-preset-footer-row';
      if (frameTimeBinding.element && typeof (frameTimeBinding.element as any).before === 'function') {
        (frameTimeBinding.element as any).before(footerRow);
      }
      (frameTimeBinding.element as any)?.remove?.();
      (adminBtn.element as any)?.remove?.();
      footerRow.append(frameTimeBinding.element, adminBtn.element);
      this.tagSection('preset', footerRow);
    }

    this.applyActiveSection();
    this.refreshDirtyState();
    this.syncLiveOverlayLoop();
  }

  /** Pick one numeric setting, then add, edit or remove its audio link. */
  private bindLinkEditor(pane: Pane, id: string, preset: Preset): { els: HTMLElement[]; addBtn?: ButtonApi } {
    const targets = linkTargets(preset);
    if (targets.length === 0) return { els: [] };
    const doc = this.getDoc();
    if (!doc) this.tagSection('react', pane.addBlade({ view: 'separator' }));
    if (!targets.some((t) => t.key === this.linkTarget)) this.linkTarget = targets[0]!.key;
    const pick = { key: this.linkTarget };
    const linkTargetBinding = pane.addBinding(pick, 'key', {
      label: 'Link or morph a setting',
      options: Object.fromEntries(targets.map((t) => [t.label, t.key])),
    });
    linkTargetBinding.on('change', (ev) => {
      this.linkTarget = String(ev.value);
      this.bind(id);
    });
    this.attachHelp(linkTargetBinding, 'Link or morph a setting', 'Pick a number setting to drive with the music, a slow wave (LFO), or a morph between two values.');
    this.tagSection('react', linkTargetBinding);
    const els: HTMLElement[] = [linkTargetBinding.element];
    const target = targets.find((t) => t.key === this.linkTarget)!;
    const setting = target.setting;
    const session = this.opts.session;
    if (!setting.link) {
      const addLinkBtn = pane.addButton({ title: 'Add audio link' });
      addLinkBtn.on('click', () => {
        session.commit(id);
        setting.link = { source: 'bass', amount: 0.2, smooth: 0.2 };
        this.bind(id);
      });
      this.attachHelp(addLinkBtn, 'Add audio link', 'Make the chosen setting follow the music or a slow wave (LFO).');
      this.tagSection('react', addLinkBtn);
      els.push(addLinkBtn.element);
      return { els, addBtn: addLinkBtn };
    }
    const link = setting.link;
    const onEdit = () => {
      session.commit(id);
      this.refreshDirtyState();
    };
    const sourceBinding = pane.addBinding(link as unknown as Record<string, unknown>, 'source', {
      label: 'Source',
      options: Object.fromEntries(AUDIO_SOURCES.map((s) => [AUDIO_SOURCE_LABELS[s] ?? formatEnumOptionLabel(s), s])),
    });
    sourceBinding.on('change', onEdit);
    this.attachHelp(sourceBinding, 'Source', 'What moves the setting: a frequency band, the beat, a song signal like drops, or a slow wave (LFO).');
    this.tagSection('react', sourceBinding);
    els.push(sourceBinding.element);
    const linkAmountBinding = pane.addBinding(link as unknown as Record<string, unknown>, 'amount', { label: 'Amount (share of range)', min: -1, max: 1, step: 0.01 });
    linkAmountBinding.on('change', onEdit);
    this.attachHelp(linkAmountBinding, 'Amount (share of range)', 'How far the link pushes the setting across its range (negative values invert the modulation).');
    this.tagSection('react', linkAmountBinding);
    els.push(linkAmountBinding.element);
    const linkSmoothBinding = pane.addBinding(link as unknown as Record<string, unknown>, 'smooth', { label: 'Smoothing', min: 0, max: 1, step: 0.01 });
    linkSmoothBinding.on('change', onEdit);
    this.attachHelp(linkSmoothBinding, 'Smoothing', 'How smoothly the setting follows the source. 0 follows instantly, 1 is very smooth.');
    this.tagSection('react', linkSmoothBinding);
    els.push(linkSmoothBinding.element);
    if (link.source.startsWith('lfo')) {
      // LFO rate (slice: adjustable LFOs). Blank means the 0.5 Hz default.
      const rateBox = { rate: (link as unknown as { rate?: number }).rate ?? LFO_RATE_DEFAULT };
      const lfoRateBinding = pane.addBinding(rateBox, 'rate', { label: 'LFO rate (Hz)', min: LFO_RATE_MIN, max: LFO_RATE_MAX, step: 0.05 });
      lfoRateBinding.on('change', (ev: { value: unknown }) => {
        (link as unknown as { rate?: number }).rate = Number(ev.value);
        onEdit();
      });
      this.attachHelp(lfoRateBinding, 'LFO rate (Hz)', 'How many times per second the slow wave goes up and down.');
      this.tagSection('react', lfoRateBinding);
      els.push(lfoRateBinding.element);
    }
    // The runner's keys are `${presetId}${L|F}…`, so the preset id goes in front.
    this.linkMonitor.value = target.meterKey ? this.opts.linkMeter?.(`${id}${target.meterKey}`) ?? 0 : 0;
    const linkMonitorBinding = pane.addBinding(this.linkMonitor, 'value', { label: 'Source now (0–1)', readonly: true, format: (v: number) => v.toFixed(2) });
    this.linkMonitorBinding = linkMonitorBinding;
    this.attachHelp(linkMonitorBinding, 'Source now (0–1)', 'The source level right now, from 0 to 1.');
    this.tagSection('react', linkMonitorBinding);
    els.push(linkMonitorBinding.element);
    const removeLinkBtn = pane.addButton({ title: 'Remove audio link' });
    removeLinkBtn.on('click', () => {
      session.commit(id);
      delete (setting as Setting).link;
      this.bind(id);
    });
    this.attachHelp(removeLinkBtn, 'Remove audio link', 'Disconnect the audio or LFO link from this setting.');
    this.tagSection('react', removeLinkBtn);
    els.push(removeLinkBtn.element);
    return { els };
  }

  /**
   * Warp field (Slice 18.4): a stack of up to four operators that bend the picture. One operator is open at a time:
   * its type, an on/off switch, and its settings (amount, scale, speed, center). Edits show on the next frame.
   */
  private bindWarpEditor(
    pane: Pane,
    id: string,
    preset: Preset,
    makeReactiveCtx?: (applyFn: () => void) => ReactiveSectionContext,
  ): void {
    const session = this.opts.session;
    const live = () => session.sceneOf(id).setWarpOps(readWarpOps(preset));
    const doc = this.getDoc();
    if (!doc) this.tagSection('look', pane.addBlade({ view: 'separator' }));

    const warpFieldFolder = pane.addFolder({ title: 'Warp Field', expanded: true });
    this.sectionFolders.push(warpFieldFolder);
    this.tagSection('look', warpFieldFolder);

    const list = preset.warp ?? [];
    if (this.warpIndex >= list.length) this.warpIndex = Math.max(0, list.length - 1);
    let warpPickBinding: any = null;
    if (list.length > 0) {
      const pick = { index: String(this.warpIndex) };
      warpPickBinding = pane.addBinding(pick, 'index', {
        label: 'Warp operator',
        options: Object.fromEntries(list.map((op, i) => [describeWarpOperator(op, i), String(i)])),
      });
      warpPickBinding.on('change', (ev: { value: unknown }) => {
        this.warpIndex = Number(ev.value);
        this.bind(id);
      });
      this.attachHelp(warpPickBinding, 'Warp operator', 'Select which warp field operator in the stack (up to 4) to edit or remove.');
      this.tagSection('look', warpPickBinding);
    }
    let newWarpTypeBinding: any = null;
    let addWarpBtn: ButtonApi | null = null;
    if (list.length < WARP_OP_MAX) {
      const typeBox = { type: this.warpAddType as string };
      newWarpTypeBinding = pane.addBinding(typeBox, 'type', { label: 'New warp operator', options: warpTypeOptions() });
      newWarpTypeBinding.on('change', (ev: { value: unknown }) => {
        if (isWarpOpType(ev.value)) this.warpAddType = ev.value;
      });
      this.attachHelp(newWarpTypeBinding, 'New warp operator', 'Choose the warp operator effect type to add to the stack.');
      this.tagSection('look', newWarpTypeBinding);
      addWarpBtn = pane.addButton({ title: 'Add warp operator' });
      addWarpBtn.on('click', () => {
        session.commit(id);
        const ops = (preset.warp ??= []);
        ops.push(newWarpOperator(this.warpAddType));
        this.warpIndex = ops.length - 1;
        live();
        this.bind(id);
      });
      attachIconOnlyButton(addWarpBtn, 'plus', 'Add warp operator', 'Append the chosen warp operator to the warp field stack');
      this.attachHelp(addWarpBtn, 'Add warp operator', 'Append the chosen warp operator to the preset’s warp field stack.');
      this.tagSection('look', addWarpBtn);
    }
    const op = list[this.warpIndex];
    let opTypeBinding: any = null;
    let opEnabledBinding: any = null;
    let warpFolders: Array<{ expanded: boolean }> = [];
    let removeWarpBtn: ButtonApi | null = null;
    if (op) {
      const onEdit = () => {
        session.commit(id);
        this.refreshDirtyState();
      };
      const typeBox = { type: op.type as string };
      opTypeBinding = pane.addBinding(typeBox, 'type', { label: 'Operator type', options: warpTypeOptions() });
      opTypeBinding.on('change', (ev: { value: unknown }) => {
        if (!isWarpOpType(ev.value)) return;
        op.type = ev.value;
        fillWarpParams(op);
        live();
        onEdit();
        this.bind(id);
      });
      this.attachHelp(opTypeBinding, 'Operator type', 'Change the effect type of the currently selected warp operator.');
      this.tagSection('look', opTypeBinding);
      opEnabledBinding = pane.addBinding(op as unknown as Record<string, unknown>, 'enabled', { label: 'Operator on' });
      opEnabledBinding.on('change', () => {
        live();
        onEdit();
      });
      this.attachHelp(opEnabledBinding, 'Operator on', 'Enable or bypass this warp operator without removing it from the stack.');
      this.tagSection('look', opEnabledBinding);
      warpFolders = this.bindSection(
        pane,
        `Warp operator ${this.warpIndex + 1}: ${WARP_OP_LABELS[op.type]}`,
        warpOpSpecs(op.type),
        op.params,
        live,
        { section: `warp${this.warpIndex}`, layerIndex: null },
        makeReactiveCtx?.(live),
      );
      if (warpFolders[0]) this.tagSection('look', warpFolders[0]);
      removeWarpBtn = pane.addButton({ title: 'Remove warp operator' });
      removeWarpBtn.on('click', () => {
        session.commit(id);
        list.splice(this.warpIndex, 1);
        if (list.length === 0) delete preset.warp;
        live();
        this.bind(id);
      });
      attachIconOnlyButton(removeWarpBtn, 'trash-2', 'Remove warp operator', 'Delete the selected warp operator from the stack');
      this.attachHelp(removeWarpBtn, 'Remove warp operator', 'Delete the selected warp operator from the stack.');
      this.tagSection('look', removeWarpBtn);
    }

    if (doc) {
      let warpPickRowEl: HTMLElement | null = warpPickBinding?.element ?? null;
      let addWarpRowEl: HTMLElement | null = null;
      if (newWarpTypeBinding?.element && addWarpBtn?.element) {
        const addWarpRow = doc.createElement('div');
        addWarpRow.className = 'studio-inline-action-row studio-add-warp-row';
        const warpBtnGroup = this.createBtnGroup(
          doc,
          removeWarpBtn ? [addWarpBtn.element, removeWarpBtn.element] : [addWarpBtn.element],
        );
        (newWarpTypeBinding.element as any)?.remove?.();
        addWarpRow.append(newWarpTypeBinding.element, warpBtnGroup);
        addWarpRowEl = addWarpRow;
        this.tagSection('look', addWarpRow);
      } else if (removeWarpBtn?.element && warpPickBinding?.element) {
        const warpPickRow = doc.createElement('div');
        warpPickRow.className = 'studio-inline-action-row studio-warp-pick-row';
        const removeGroup = this.createBtnGroup(doc, [removeWarpBtn.element]);
        (warpPickBinding.element as any)?.remove?.();
        warpPickRow.append(warpPickBinding.element, removeGroup);
        warpPickRowEl = warpPickRow;
        this.tagSection('look', warpPickRow);
      }

      this.mountInFolder(warpFieldFolder, [
        warpPickRowEl,
        addWarpRowEl,
        opTypeBinding?.element,
        opEnabledBinding?.element,
        (warpFolders[0] as any)?.element,
      ]);
    }
  }

  /**
   * Reactions (Slice 17.6): this preset's reaction style, and a list of its own reactions (when it happens, what
   * happens, which Feedback or Post control, how much, how long to ease). Edits are live: the render loop notices
   * the change on the next frame.
   */
  private bindReactionEditor(pane: Pane, id: string, preset: Preset): void {
    const session = this.opts.session;
    const doc = this.getDoc();
    if (!doc) this.tagSection('react', pane.addBlade({ view: 'separator' }));
    const reactionsFolder = pane.addFolder({ title: 'Reactions', expanded: false });
    this.sectionFolders.push(reactionsFolder);
    this.tagSection('react', reactionsFolder);
    const els: HTMLElement[] = [];
    const styleBox = { style: preset.reactionStyle ?? REACTION_STYLE_GLOBAL };
    const reactionStyleBinding = pane.addBinding(styleBox, 'style', {
      label: 'Reaction style',
      options: reactionStyleOptions(),
    });
    reactionStyleBinding.on('change', (ev) => {
      const style = parseReactionStyle(ev.value);
      if (style) preset.reactionStyle = style;
      else delete preset.reactionStyle;
      session.commit(id);
    });
    this.attachHelp(reactionStyleBinding, 'Reaction style', 'Override the global reaction style for this preset, or follow the global setting.');
    this.tagSection('react', reactionStyleBinding);
    els.push(reactionStyleBinding.element);

    const list = preset.reactions ?? [];
    if (this.reactionIndex >= list.length) this.reactionIndex = Math.max(0, list.length - 1);
    const targets = reactionTargets(preset);
    if (list.length > 0) {
      const pick = { index: String(this.reactionIndex) };
      const reactionPickBinding = pane.addBinding(pick, 'index', {
        label: 'Reaction',
        options: Object.fromEntries(list.map((r, i) => [`${i + 1}. ${describeReaction(r)}`, String(i)])),
      });
      reactionPickBinding.on('change', (ev) => {
        this.reactionIndex = Number(ev.value);
        this.bind(id);
      });
      this.attachHelp(reactionPickBinding, 'Reaction', 'Select which beat or section reaction rule to inspect, edit, or remove.');
      this.tagSection('react', reactionPickBinding);
      els.push(reactionPickBinding.element);
    }
    if (list.length < MAX_REACTIONS) {
      const addReactionBtn = pane.addButton({ title: 'Add reaction' });
      addReactionBtn.on('click', () => {
        session.commit(id);
        const reactions = (preset.reactions ??= []);
        reactions.push(newReaction(targets[0]));
        this.reactionIndex = reactions.length - 1;
        this.bind(id);
      });
      this.attachHelp(addReactionBtn, 'Add reaction', 'Add a rule that nudges a Feedback or Post setting on a beat, a section change or a timer.');
      this.tagSection('react', addReactionBtn);
      els.push(addReactionBtn.element);
    }
    const reaction = list[this.reactionIndex];
    if (!reaction) {
      if (doc) this.mountInFolder(reactionsFolder, els);
      return;
    }

    const onEdit = () => {
      session.commit(id);
      this.refreshDirtyState();
    };
    const trigger = { type: reaction.trigger.type as string };
    const whenBinding = pane.addBinding(trigger, 'type', {
      label: 'When',
      options: Object.fromEntries(TRIGGER_TYPES.map((t) => [TRIGGER_LABELS[t], t])),
    });
    whenBinding.on('change', (ev) => {
      reaction.trigger = triggerOf(String(ev.value) as TriggerType, reaction.trigger.n);
      onEdit();
      this.bind(id);
    });
    this.attachHelp(whenBinding, 'When', 'Event or rhythmic cadence that fires this reaction.');
    this.tagSection('react', whenBinding);
    els.push(whenBinding.element);
    if (reaction.trigger.type === 'everyNBeats') {
      const everyBeatsBinding = pane.addBinding(reaction.trigger as unknown as Record<string, unknown>, 'n', { label: 'Every how many beats', min: 1, max: REACTION_EVERY_BEATS_MAX, step: 1 });
      everyBeatsBinding.on('change', onEdit);
      this.attachHelp(everyBeatsBinding, 'Every how many beats', 'Number of detected beats between each reaction trigger.');
      this.tagSection('react', everyBeatsBinding);
      els.push(everyBeatsBinding.element);
    } else if (reaction.trigger.type === 'everyNSeconds') {
      const everySecBinding = pane.addBinding(reaction.trigger as unknown as Record<string, unknown>, 'n', { label: 'Every how many seconds', min: REACTION_EVERY_SECONDS_MIN, max: REACTION_EVERY_SECONDS_MAX, step: 0.25 });
      everySecBinding.on('change', onEdit);
      this.attachHelp(everySecBinding, 'Every how many seconds', 'Interval in seconds between each periodic reaction trigger.');
      this.tagSection('react', everySecBinding);
      els.push(everySecBinding.element);
    }
    const responseBinding = pane.addBinding(reaction as unknown as Record<string, unknown>, 'response', {
      label: 'What happens',
      options: Object.fromEntries(RESPONSE_TYPES.map((r) => [RESPONSE_LABELS[r], r])),
    });
    responseBinding.on('change', onEdit);
    this.attachHelp(responseBinding, 'What happens', 'How the target control responds when triggered (Kick, Step, Flip, Drift, or Pick).');
    this.tagSection('react', responseBinding);
    els.push(responseBinding.element);
    const where = { key: reactionTargetKey(reaction.target) };
    // A control that is hidden right now (for example Warp in a mode that does not use it) stays pickable if it is already chosen.
    const options = Object.fromEntries(targets.map((t) => [t.label, t.key]));
    if (!targets.some((t) => t.key === where.key)) options[`${reaction.target.group === 'post' ? 'Post' : 'Feedback'} · ${reaction.target.name}`] = where.key;
    const whichControlBinding = pane.addBinding(where, 'key', { label: 'Which control', options });
    whichControlBinding.on('change', (ev) => {
      const next = parseReactionTargetKey(String(ev.value));
      if (next) reaction.target = next;
      onEdit();
    });
    this.attachHelp(whichControlBinding, 'Which control', 'Feedback or Post parameter driven by this reaction.');
    this.tagSection('react', whichControlBinding);
    els.push(whichControlBinding.element);
    const reactionAmountBinding = pane.addBinding(reaction as unknown as Record<string, unknown>, 'amount', { label: 'Amount (share of range)', min: -REACTION_AMOUNT_MAX, max: REACTION_AMOUNT_MAX, step: 0.01 });
    reactionAmountBinding.on('change', onEdit);
    this.attachHelp(reactionAmountBinding, 'Amount (share of range)', 'Strength and direction of the reaction across the target control’s range.');
    this.tagSection('react', reactionAmountBinding);
    els.push(reactionAmountBinding.element);
    const reactionEaseBinding = pane.addBinding(reaction as unknown as Record<string, unknown>, 'ease', { label: 'Ease time (s)', min: 0, max: REACTION_EASE_MAX, step: 0.05 });
    reactionEaseBinding.on('change', onEdit);
    this.attachHelp(reactionEaseBinding, 'Ease time (s)', 'Time in seconds for the reaction impulse to settle or transition.');
    this.tagSection('react', reactionEaseBinding);
    els.push(reactionEaseBinding.element);
    const removeReactionBtn = pane.addButton({ title: 'Remove reaction' });
    removeReactionBtn.on('click', () => {
      session.commit(id);
      list.splice(this.reactionIndex, 1);
      if (list.length === 0) delete preset.reactions;
      this.bind(id);
    });
    this.attachHelp(removeReactionBtn, 'Remove reaction', 'Delete the selected reaction rule from this preset.');
    this.tagSection('react', removeReactionBtn);
    els.push(removeReactionBtn.element);
    if (doc) this.mountInFolder(reactionsFolder, els);
  }

  /** Morph the setting picked in the link editor: it swings between its value and a second value (slice E-c). */
  private bindMorphEditor(pane: Pane, id: string, preset: Preset): { els: HTMLElement[]; addBtn?: ButtonApi } {
    const target = linkTargets(preset).find((t) => t.key === this.linkTarget);
    if (!target || (target.spec.type !== 'float' && target.spec.type !== 'int')) return { els: [] };
    const { spec, setting } = target;
    const session = this.opts.session;
    const onEdit = () => {
      session.commit(id);
      this.refreshDirtyState();
    };
    if (!setting.morph) {
      const addMorphBtn = pane.addButton({ title: 'Add morph (swing to a second value)' });
      addMorphBtn.on('click', () => {
        session.commit(id);
        setting.morph = { to: morphTargetFor(spec, setting.value), rate: MORPH_RATE_DEFAULT };
        this.bind(id);
      });
      this.attachHelp(addMorphBtn, 'Add morph', 'Swing the chosen setting back and forth between its value and a second value.');
      this.tagSection('react', addMorphBtn);
      return { els: [addMorphBtn.element], addBtn: addMorphBtn };
    }
    const morph = setting.morph;
    const morphToBinding = pane.addBinding(morph as unknown as Record<string, unknown>, 'to', {
      label: 'Morph to',
      min: spec.min,
      max: spec.max,
      step: spec.step,
    });
    morphToBinding.on('change', onEdit);
    this.attachHelp(morphToBinding, 'Morph to', 'Second target value that the setting smoothly swings toward and back from.');
    this.tagSection('react', morphToBinding);
    const morphRateBinding = pane.addBinding(morph as unknown as Record<string, unknown>, 'rate', {
      label: 'Morph rate (cycles/s)',
      min: MORPH_RATE_MIN,
      max: MORPH_RATE_MAX,
      step: 0.01,
    });
    morphRateBinding.on('change', onEdit);
    this.attachHelp(morphRateBinding, 'Morph rate (cycles/s)', 'How many full back-and-forth swings per second.');
    this.tagSection('react', morphRateBinding);
    const removeMorphBtn = pane.addButton({ title: 'Remove morph' });
    removeMorphBtn.on('click', () => {
      session.commit(id);
      delete (setting as Setting).morph;
      this.bind(id);
    });
    this.attachHelp(removeMorphBtn, 'Remove morph', 'Stop morphing this setting and keep its base value.');
    this.tagSection('react', removeMorphBtn);
    return { els: [morphToBinding.element, morphRateBinding.element, removeMorphBtn.element] };
  }

  private bindActiveLinksOverview(pane: Pane, id: string, preset: Preset): void {
    const folder = pane.addFolder({ title: '⚡ Active Links', expanded: false });
    this.sectionFolders.push(folder);
    this.tagSection('react', folder);

    const folderEl = (folder as any).element as HTMLElement | undefined;
    const doc =
      folderEl?.ownerDocument ??
      this.body.ownerDocument ??
      (typeof document !== 'undefined' ? document : null);
    if (!doc) return;

    const host = doc.createElement('div');
    host.className = 'mv-active-links';
    const mount =
      (folderEl && typeof folderEl.querySelector === 'function' ? folderEl.querySelector('.tp-fldv_c') : null) ??
      folderEl ??
      this.body;
    if (mount && typeof mount.append === 'function') {
      mount.append(host);
    } else if (mount && typeof mount.appendChild === 'function') {
      mount.appendChild(host);
    }

    this.activeLinksHostEl = host;
    this.refreshActiveLinksOverview(id, preset);
  }

  private refreshActiveLinksOverview(id: string, preset: Preset): void {
    const host = this.activeLinksHostEl;
    if (!host) return;
    const doc =
      host.ownerDocument ??
      this.body.ownerDocument ??
      (typeof document !== 'undefined' ? document : null);
    if (!doc) return;

    if (typeof host.replaceChildren === 'function') {
      host.replaceChildren();
    } else {
      host.textContent = '';
    }

    const session = this.opts.session;
    const monitor = typeof session.monitorOf === 'function' ? session.monitorOf(id) : undefined;

    interface ActiveTargetEntry {
      label: string;
      setting: Setting;
      spec: ParamSpec;
      meterKey: string;
      warpIndex?: number;
    }

    const activeTargets: ActiveTargetEntry[] = [];
    let live = 0;
    preset.layers.forEach((layer, i) => {
      const k = isLayerRendered(layer, i, monitor) ? live++ : -1;
      const layerTitle = formatLayerTitle(layer, i);
      for (const spec of LAYER_SPECS[layer.type] ?? []) {
        if (!isLinkableSpecType(spec.type)) continue;
        const setting = layer.params[spec.name];
        if (!setting || (!setting.link && !setting.morph)) continue;
        activeTargets.push({
          label: `${layerTitle} · ${spec.label}`,
          setting,
          spec,
          meterKey: k >= 0 ? `L${k}.${spec.name}` : '',
        });
      }
    });
    (preset.warp ?? []).forEach((op, w) => {
      for (const spec of warpOpSpecs(op.type)) {
        if (!isLinkableSpecType(spec.type)) continue;
        const setting = op.params[spec.name];
        if (!setting || (!setting.link && !setting.morph)) continue;
        activeTargets.push({
          label: `Warp ${w + 1}. ${WARP_OP_LABELS[op.type]} · ${spec.label}`,
          setting,
          spec,
          meterKey: `W${w}.${spec.name}`,
          warpIndex: w,
        });
      }
    });
    for (const spec of SCHEMAS.feedback) {
      if (!isLinkableSpecType(spec.type)) continue;
      const setting = preset.feedback[spec.name];
      if (!setting || (!setting.link && !setting.morph)) continue;
      activeTargets.push({
        label: `Feedback · ${spec.label}`,
        setting,
        spec,
        meterKey: `F.${spec.name}`,
      });
    }
    for (const spec of SCHEMAS.post) {
      if (!isLinkableSpecType(spec.type)) continue;
      const setting = preset.post[spec.name];
      if (!setting || (!setting.link && !setting.morph)) continue;
      activeTargets.push({
        label: `Post · ${spec.label}`,
        setting,
        spec,
        meterKey: `P.${spec.name}`,
      });
    }

    const activeOpacityLayers = preset.layers
      .map((layer, index) => ({ layer, index }))
      .filter((item) => Boolean(item.layer.opacityLink));

    const totalActive = activeTargets.length + activeOpacityLayers.length;
    if (totalActive === 0) {
      const empty = doc.createElement('div');
      empty.className = 'mv-active-links-empty';
      empty.textContent = 'No reactive links yet. Tap ⚡ on any slider above.';
      host.append(empty);
      return;
    }

    const header = doc.createElement('div');
    header.className = 'mv-active-links-head';
    const count = doc.createElement('span');
    count.className = 'mv-active-links-count';
    count.textContent = `${totalActive} active`;

    const clearAllBtn = doc.createElement('button');
    clearAllBtn.type = 'button';
    clearAllBtn.className = 'mv-active-links-clear-all';
    clearAllBtn.textContent = 'Clear All';
    clearAllBtn.addEventListener?.('click', () => {
      for (const t of activeTargets) {
        delete t.setting.link;
        delete t.setting.morph;
      }
      for (const layer of preset.layers) {
        delete layer.opacityLink;
      }
      session.commit(id, Date.now(), true);
      this.refreshDirtyState();
      const scene = session.sceneOf(id);
      applyPresetToScene(preset, scene);
      scene.setWarpOps?.(readWarpOps(preset));
      session.refreshPost(id);
      for (const h of this.reactiveHandles) {
        h.syncVisual();
        h.updateLiveOverlay(undefined, false);
      }
      this.refreshActiveLinksOverview(id, preset);
      this.syncLiveOverlayLoop();
    });
    header.append(count, clearAllBtn);
    host.append(header);

    const items: Array<{
      label: string;
      summary: string;
      onJump: () => void;
      onRemove: () => void;
    }> = [];

    for (const { layer, index } of activeOpacityLayers) {
      const label = `${formatLayerTitle(layer, index)} · Opacity`;
      const summary = summarizeAudioLink(layer.opacityLink);
      items.push({
        label,
        summary,
        onJump: () => {
          this.setActiveSection('layers');
          if (this.selected !== index) {
            this.selected = index;
            this.bind(id);
          }
          const reg = this.reactiveTargets.get(`${id}L_opacity_${index}`);
          if (!reg) return;
          for (const f of reg.folders) {
            f.expanded = true;
          }
          reg.handle.openDrawer();
          if (reg.element && typeof (reg.element as any).scrollIntoView === 'function') {
            (reg.element as any).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        },
        onRemove: () => {
          delete layer.opacityLink;
          session.commit(id, Date.now(), true);
          this.refreshDirtyState();
          const reg = this.reactiveTargets.get(`${id}L_opacity_${index}`);
          if (reg?.apply) {
            reg.apply();
          } else {
            applyPresetToScene(preset, session.sceneOf(id));
          }
          if (reg) {
            reg.handle.syncVisual();
            reg.handle.updateLiveOverlay(undefined, false);
          }
          this.refreshActiveLinksOverview(id, preset);
          this.syncLiveOverlayLoop();
        },
      });
    }

    for (const target of activeTargets) {
      const summary =
        target.spec.type === 'enum' && target.setting.link && !target.setting.morph
          ? `${target.setting.link.source} · ${target.setting.link.cooldownSec ?? LINK_COOLDOWN_DEFAULT}s`
          : summarizeAudioLink(target.setting.link, target.setting.morph);
      items.push({
        label: target.label,
        summary,
        onJump: () => {
          const targetSection: StudioSection =
            target.warpIndex !== undefined ||
            target.meterKey.startsWith('F.') ||
            target.meterKey.startsWith('P.') ||
            target.meterKey.startsWith('W')
              ? 'look'
              : 'layers';
          this.setActiveSection(targetSection);
          if (target.warpIndex !== undefined && this.warpIndex !== target.warpIndex) {
            this.warpIndex = target.warpIndex;
            this.bind(id);
          }
          const reg = target.meterKey ? this.reactiveTargets.get(`${id}${target.meterKey}`) : undefined;
          if (!reg) return;
          for (const f of reg.folders) {
            f.expanded = true;
          }
          reg.handle.openDrawer();
          if (reg.element && typeof (reg.element as any).scrollIntoView === 'function') {
            (reg.element as any).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          }
        },
        onRemove: () => {
          delete target.setting.link;
          delete target.setting.morph;
          session.commit(id, Date.now(), true);
          this.refreshDirtyState();
          const reg = target.meterKey ? this.reactiveTargets.get(`${id}${target.meterKey}`) : undefined;
          if (reg?.apply) {
            reg.apply();
          } else {
            const scene = session.sceneOf(id);
            applyPresetToScene(preset, scene);
            scene.setWarpOps?.(readWarpOps(preset));
            session.refreshPost(id);
          }
          if (reg) {
            reg.handle.syncVisual();
            reg.handle.updateLiveOverlay(undefined, false);
          }
          this.refreshActiveLinksOverview(id, preset);
          this.syncLiveOverlayLoop();
        },
      });
    }

    const list = doc.createElement('div');
    list.className = 'mv-active-links-list';
    for (const item of items) {
      const row = doc.createElement('div');
      row.className = 'mv-active-links-row';

      const jumpBtn = doc.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'mv-active-links-jump';
      jumpBtn.title = `Jump to ${item.label}`;

      const labelSpan = doc.createElement('span');
      labelSpan.className = 'mv-active-links-label';
      labelSpan.textContent = item.label;

      const summarySpan = doc.createElement('span');
      summarySpan.className = 'mv-active-links-summary';
      summarySpan.textContent = item.summary;

      jumpBtn.append(labelSpan, summarySpan);
      jumpBtn.addEventListener?.('click', item.onJump);

      const removeBtn = doc.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'mv-active-links-remove';
      removeBtn.textContent = '×';
      removeBtn.title = `Remove ${item.label} reactivity`;
      removeBtn.setAttribute?.('aria-label', `Remove ${item.label} reactivity`);
      removeBtn.addEventListener?.('click', item.onRemove);

      row.append(jumpBtn, removeBtn);
      list.append(row);
    }
    host.append(list);
  }

  private disposeReactiveHandles(): void {
    for (const h of this.reactiveHandles) {
      h.dispose();
    }
    this.reactiveHandles = [];
  }

  private hasActiveReactiveLinks(): boolean {
    if (!this.id || this.reactiveHandles.length === 0) return false;
    const entry = this.opts.session.get(this.id);
    return Boolean(entry && hasLinks(entry.preset));
  }

  private syncLiveOverlayLoop(): void {
    const shouldRun =
      this.visible &&
      typeof requestAnimationFrame === 'function' &&
      this.hasActiveReactiveLinks();
    if (!shouldRun) {
      this.stopLiveOverlayLoop();
      return;
    }
    if (this.rafId !== null) return;
    const tick = () => {
      if (!this.visible || !this.hasActiveReactiveLinks()) {
        this.rafId = null;
        return;
      }
      const calm = this.opts.isCalm?.() ?? false;
      for (const h of this.reactiveHandles) {
        h.updateLiveOverlay(this.opts.linkResolved?.(h.meterKey), calm);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLiveOverlayLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    for (const h of this.reactiveHandles) {
      h.updateLiveOverlay(undefined, false);
    }
  }

  private bindSection(
    pane: Pane,
    title: string,
    specs: readonly ParamSpec[],
    settings: Settings,
    apply: () => void,
    edit: { section: string; layerIndex: number | null },
    reactiveCtx?: ReactiveSectionContext,
  ): Array<{ expanded: boolean }> {
    const onEdit = this.opts.onEdit;
    const res = bindSection(
      pane,
      title,
      specs,
      settings,
      apply,
      () => {
        this.opts.session.commit(this.id);
        this.refreshDirtyState();
      },
      (spec) => renderHelperContent(this.helperBar, spec),
      onEdit
        ? (spec, value) => onEdit({ presetId: this.id, section: edit.section, layerIndex: edit.layerIndex, name: spec.name, value })
        : undefined,
      reactiveCtx,
    );
    if (res.folders) {
      this.sectionFolders.push(...res.folders);
      return res.folders;
    }
    return [];
  }

  /** Expand all collapsible section and category headers in Studio. */
  expandAll(): void {
    for (const folder of this.sectionFolders) {
      folder.expanded = true;
    }
  }

  /** Collapse all collapsible section and category headers in Studio. */
  collapseAll(): void {
    for (const folder of this.sectionFolders) {
      folder.expanded = false;
    }
  }

  /** Preset whose Feedback and Post look the Mashup button copies. */
  private mashupFrom = '';

  /** Other presets the Mashup can copy a look from, as { label: id }. A repeated name gets its id added. */
  private mashupOptions(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const e of this.opts.session.list()) {
      if (e.id === this.id) continue;
      const label = out[e.preset.name] === undefined ? e.preset.name : `${e.preset.name} (${e.id})`;
      out[label] = e.id;
    }
    return out;
  }

  /** Copies the chosen preset's look (Feedback, Post, warp, reactions) onto this preset's layers, as one undo step. */
  private mashup(): void {
    const session = this.opts.session;
    const entry = session.get(this.id);
    const source = session.get(this.mashupFrom);
    if (!entry || !source || source.id === entry.id) {
      showToast('Pick a different preset to take the look from');
      return;
    }
    applyMashup(entry.preset, source.preset);
    session.commit(this.id, Date.now(), true);
    session.rebuild(this.id);
    this.bind(this.id);
    showToast(`Look taken from ${source.preset.name} (undo to go back)`);
  }

  /** Seed for "Randomize this layer". 0 picks a new one each click. */
  private layerSeed = 0;

  /** Randomize only the selected layer from a seed (repeatable), as one undo step. */
  private varyLayer(): void {
    const session = this.opts.session;
    const entry = session.get(this.id);
    const layer = entry?.preset.layers[this.selected];
    if (!entry || !layer) return;
    const seed = this.layerSeed > 0 ? this.layerSeed : newLayerSeed();
    layer.params = randomiseLayerSettings(layer.params, LAYER_SPECS[layer.type] ?? [], seed);
    session.commit(this.id, Date.now(), true);
    session.rebuild(this.id);
    this.bind(this.id);
    showToast(`Layer randomized with seed ${seed} (type it in Layer seed to repeat)`);
  }

  /** Randomize or mutate every unlocked layer (and feedback/post), as one undo step. */
  private vary(kind: 'random' | 'mutate'): void {
    const session = this.opts.session;
    const entry = session.get(this.id);
    if (!entry) return;
    const rng = Math.random;
    entry.preset.layers.forEach((layer, i) => {
      if (this.locked.has(i)) return;
      const specs = LAYER_SPECS[layer.type] ?? [];
      layer.params = kind === 'random' ? randomiseSettings(layer.params, specs, rng) : mutateSettings(layer.params, specs, rng);
    });
    if (kind === 'random') {
      entry.preset.feedback = randomiseSettings(entry.preset.feedback, SCHEMAS.feedback, rng);
      entry.preset.post = randomiseSettings(entry.preset.post, SCHEMAS.post, rng);
    } else {
      entry.preset.feedback = mutateSettings(entry.preset.feedback, SCHEMAS.feedback, rng);
      entry.preset.post = mutateSettings(entry.preset.post, SCHEMAS.post, rng);
    }
    session.commit(this.id, Date.now(), true);
    session.rebuild(this.id);
    this.bind(this.id);
    showToast(kind === 'random' ? 'Randomized (undo to go back)' : 'Mutated (undo to go back)');
  }

  private move(delta: -1 | 1): void {
    const layers = this.opts.session.get(this.id)!.preset.layers;
    const target = this.selected + delta;
    if (target < 0 || target >= layers.length) return;
    [layers[this.selected], layers[target]] = [layers[target]!, layers[this.selected]!];
    this.opts.session.swapMonitor(this.id, this.selected, target);
    this.selected = target;
    this.structure();
  }

  /** After a layer-list change: record for undo, rebuild the scene from the working copy, redraw. */
  private structure(): void {
    this.opts.session.commit(this.id);
    this.locked.clear();
    this.opts.session.rebuild(this.id);
    this.bind(this.id);
  }

  /** Show the in-panel name field for Save as. OK saves under the typed name; Cancel or Escape changes nothing. */
  private openSaveAsField(id: string, defaultName: string): void {
    this.closeSaveAsField();
    this.closeInlinePrompt();
    const doc = this.getDoc();
    if (!doc) return;
    const session = this.opts.session;
    const field = doc.createElement('div');
    field.style.display = 'flex';
    field.style.flexWrap = 'wrap';
    field.style.gap = '6px';
    field.style.padding = '6px';
    const input = doc.createElement('input');
    input.type = 'text';
    input.value = defaultName;
    input.setAttribute('aria-label', 'Name for the new preset');
    const msg = doc.createElement('span');
    msg.setAttribute('role', 'alert');
    const ok = doc.createElement('button');
    ok.type = 'button';
    ok.textContent = 'OK';
    const cancel = doc.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    const submit = () => {
      const check = validatePresetName(input.value);
      if (!check.ok) {
        msg.textContent = check.message;
        (input as any).focus?.();
        return;
      }
      this.closeSaveAsField();
      this.run(() => this.opts.switchTo(session.saveAs(id, check.name)), 'Saved as new preset');
    };
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submit();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        this.closeSaveAsField();
      }
    });
    ok.addEventListener('click', submit);
    cancel.addEventListener('click', () => this.closeSaveAsField());
    this.attachHelp(input, 'New preset name', 'Enter a name for the new copy of this preset.');
    this.attachHelp(ok, 'Confirm Save as', 'Save the preset under the typed name.');
    this.attachHelp(cancel, 'Cancel Save as', 'Close the name prompt without saving a copy.');
    field.append(input, ok, cancel, msg);
    if (typeof (this.body as any).prepend === 'function') {
      (this.body as any).prepend(field);
    } else if (this.body.firstChild && typeof (this.body.firstChild as any).before === 'function') {
      (this.body.firstChild as any).before(field);
    } else {
      this.body.append(field);
    }
    this.saveAsField = field;
    (input as any).focus?.();
    (input as any).select?.();
  }

  private closeSaveAsField(): void {
    if (!this.saveAsField) return;
    if (typeof (this.saveAsField as any).remove === 'function') {
      (this.saveAsField as any).remove();
    } else {
      this.saveAsField.parentElement?.removeChild?.(this.saveAsField);
    }
    this.saveAsField = null;
  }

  /** First tap arms Delete for DELETE_CONFIRM_MS. A tap inside that window deletes. */
  private onDeleteTap(btn: ButtonApi, id: string): void {
    const step = nextDeleteTap(this.deleteArmedAt, Date.now());
    this.disarmDelete();
    if (step.confirm) {
      const isBuiltin = Boolean(this.opts.session.get(id)?.builtin);
      if (isBuiltin) {
        this.runAdmin(() => {
          if (typeof this.opts.session.removeSystemPreset === 'function') {
            deleteSystemPresetAction(this.opts.session, id);
          } else {
            this.opts.session.remove(id);
            showToast('System preset removed locally (remote sync offline)');
          }
          const remaining = this.opts.session.list();
          const nextId = this.opts.session.shownId ?? remaining.find((e) => e.id !== id)?.id ?? 'crown';
          this.opts.switchTo(nextId);
        });
      } else {
        this.run(() => {
          this.opts.session.remove(id);
          this.opts.switchTo('crown');
        }, 'Deleted');
      }
      return;
    }
    this.deleteArmedAt = step.armedAt;
    this.deleteBtn = btn;
    btn.title = DELETE_ARMED_LABEL;
    btn.element.classList?.add?.('studio-delete-armed');
    const delBtnEl = (btn.element.querySelector?.('.tp-btnv_b') as HTMLElement | null) ?? btn.element;
    delBtnEl?.setAttribute?.('aria-label', DELETE_ARMED_LABEL);
    delBtnEl?.setAttribute?.('title', DELETE_ARMED_LABEL);
    if (delBtnEl) (delBtnEl as { title?: string }).title = DELETE_ARMED_LABEL;
    this.deleteLive.textContent = deleteAnnouncement(true);
    this.deleteTimer = setTimeout(() => this.disarmDelete(), DELETE_CONFIRM_MS) as unknown as number;
  }

  /** Return Delete to its idle state and clear the timer. */
  private disarmDelete(): void {
    if (this.deleteTimer !== undefined) clearTimeout(this.deleteTimer);
    this.deleteTimer = undefined;
    this.deleteArmedAt = null;
    if (this.deleteBtn) {
      this.deleteBtn.title = DELETE_LABEL;
      this.deleteBtn.element.classList?.remove?.('studio-delete-armed');
      const delBtnEl = (this.deleteBtn.element.querySelector?.('.tp-btnv_b') as HTMLElement | null) ?? this.deleteBtn.element;
      delBtnEl?.setAttribute?.('aria-label', DELETE_LABEL);
      delBtnEl?.setAttribute?.('title', DELETE_LABEL);
      if (delBtnEl) (delBtnEl as { title?: string }).title = DELETE_LABEL;
    }
    this.deleteLive.textContent = deleteAnnouncement(false);
  }

  private formatSaveTitle(id: string, isSystemAdmin: boolean): string {
    const dirty = this.opts.session.isDirty(id) ? ' *' : '';
    return isSystemAdmin ? `Save System Preset${dirty}` : `Save${dirty}`;
  }

  private refreshDirtyState(): void {
    if (!this.id) return;
    const entry = this.opts.session.get(this.id);
    if (!entry) return;
    const dirty = Boolean(this.opts.session.isDirty(this.id));
    if (this.presetDirtyDot) {
      this.presetDirtyDot.hidden = !dirty;
    }
    if (this.presetTabBtn) {
      if (dirty) {
        this.presetTabBtn.classList?.add?.('studio-tab-dirty');
      } else {
        this.presetTabBtn.classList?.remove?.('studio-tab-dirty');
      }
      this.presetTabBtn.setAttribute?.('data-dirty', dirty ? 'true' : 'false');
      this.presetTabBtn.setAttribute?.('aria-label', dirty ? 'Preset (unsaved changes)' : 'Preset');
    }
    if (this.saveBtn && !(entry.builtin && !this.isAdmin())) {
      const isSystemAdmin = entry.builtin && this.isAdmin();
      const nextTitle = this.formatSaveTitle(this.id, isSystemAdmin);
      if (this.saveBtn.title !== nextTitle) {
        this.saveBtn.title = nextTitle;
      }
      const visibleSaveLabel = isSystemAdmin ? (dirty ? 'Save System *' : 'Save System') : nextTitle;
      updateButtonVisibleLabel(this.saveBtn, visibleSaveLabel);
      const saveBtnEl = (this.saveBtn.element.querySelector?.('.tp-btnv_b') as HTMLElement | null) ?? this.saveBtn.element;
      saveBtnEl?.setAttribute?.('aria-label', nextTitle);
      saveBtnEl?.setAttribute?.('title', nextTitle);
      if (saveBtnEl) (saveBtnEl as { title?: string }).title = nextTitle;
    }
    if (this.undoBtn && typeof this.opts.session.canUndo === 'function') {
      this.undoBtn.disabled = !this.opts.session.canUndo(this.id);
    }
    if (this.redoBtn && typeof this.opts.session.canRedo === 'function') {
      this.redoBtn.disabled = !this.opts.session.canRedo(this.id);
    }
  }

  private runAdmin(action: () => void): void {
    try {
      action();
      const stillThere = this.opts.session.get(this.id) ? this.id : 'crown';
      this.bind(stillThere);
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  private run(action: () => void, doneMessage: string): void {
    try {
      action();
      showToast(doneMessage);
      const stillThere = this.opts.session.get(this.id) ? this.id : 'crown';
      this.bind(stillThere);
    } catch (err) {
      showToast((err as Error).message);
    }
  }

  private exportFile(id: string): void {
    const text = this.opts.session.exportJson(id, true);
    const name = (this.opts.session.get(id)?.preset.name ?? 'preset').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name || 'preset'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private importFile(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const res = this.opts.session.importAsset(await file.text());
        showToast(assetImportMessage(res));
        if (res.kind === 'preset' && res.id) this.opts.switchTo(res.id);
      } catch (err) {
        showToast((err as Error).message);
      }
    });
    input.click();
  }
}
