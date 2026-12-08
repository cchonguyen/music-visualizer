// Studio Basic / Advanced view choice (Slice 15.4), kept in browser storage and shared between open panels.
import { tierOf } from '../presets/layerSchemas';
import { isSpecVisible, type ParamSpec, type ParamValue } from '../presets/schema';

/** Studio view choice (Slice 15.4). Stored under one key; every read and write tolerates missing or failing storage. */
export type StudioView = 'basic' | 'advanced';

export const STUDIO_VIEW_KEY = 'mv.studio.view';

export const viewSubscribers = new Set<(v: StudioView) => void>();

export let sessionView: StudioView | null = null;

export function loadStudioView(): StudioView {
  try {
    const raw = globalThis.localStorage?.getItem(STUDIO_VIEW_KEY);
    if (raw === 'basic' || raw === 'advanced') return raw;
  } catch {
    // storage unavailable: fall through
  }
  return sessionView ?? 'basic';
}

export function saveStudioView(view: StudioView): void {
  sessionView = view;
  try {
    globalThis.localStorage?.setItem(STUDIO_VIEW_KEY, view);
  } catch {
    // storage unavailable: the choice lasts for this session only
  }
}

/** True when a control shows in `view`: showWhen still decides first, then the tier (untiered = advanced). */
export function isSpecShown(spec: ParamSpec, values: Record<string, ParamValue>, view: StudioView): boolean {
  return isSpecVisible(spec, values) && (view === 'advanced' || tierOf(spec) === 'basic');
}

/** Quick-switch Studio effect section tabs (Stage 33). */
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

export let sessionSection: StudioSection | null = null;

export function loadStudioSection(): StudioSection {
  try {
    const raw = globalThis.localStorage?.getItem(STUDIO_SECTION_KEY);
    if (isStudioSection(raw)) return raw;
  } catch {
    // storage unavailable: fall through
  }
  return sessionSection ?? 'layers';
}

export function saveStudioSection(section: StudioSection): void {
  sessionSection = section;
  try {
    globalThis.localStorage?.setItem(STUDIO_SECTION_KEY, section);
  } catch {
    // storage unavailable: the choice lasts for this session only
  }
}
