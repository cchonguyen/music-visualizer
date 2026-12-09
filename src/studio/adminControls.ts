/**
 * Studio Admin UI Controls & System Preset Management.
 * Sector 487 (Stage 11 Administrator System Preset Management).
 */

import type { IAdminGateway, AdminSessionState } from '../presets/adminGateway';
import type { PresetSession, RemotePresetResult } from '../presets/session';
import type { SystemSubfolder } from '../presets/builtin';
import { SYSTEM_SUBFOLDER_LABELS } from '../presets/builtin';
import { showToast } from '../ui/toast';

export type { AdminSessionState };

export const ADMIN_BADGE_LABEL = 'Admin mode on';
export const ADMIN_ACCESS_LABEL = 'Admin Access';
export const EXIT_ADMIN_LABEL = 'Exit Admin Mode';
export const DELETE_ARMED_LABEL = 'Tap again to delete';
export const DELETE_LABEL = 'Delete';

export type StudioIconName =
  | 'crown'
  | 'alert-triangle'
  | 'external-link'
  | 'x'
  | 'chevrons-up-down'
  | 'chevrons-down-up'
  | 'copy'
  | 'arrow-up'
  | 'arrow-down'
  | 'trash-2'
  | 'plus'
  | 'shuffle'
  | 'save'
  | 'file-plus'
  | 'undo-2'
  | 'redo-2'
  | 'folder-plus'
  | 'pencil'
  | 'download'
  | 'upload'
  | 'folder-down'
  | 'folder-up'
  | 'sparkles'
  | 'move-vertical'
  | 'camera';

const SVG_NS = 'http://www.w3.org/2000/svg';

const STUDIO_ICON_PATHS: Record<StudioIconName, readonly string[]> = {
  crown: [
    'M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z',
    'M5 21h14',
  ],
  'alert-triangle': [
    'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3',
    'M12 9v4',
    'M12 17h.01',
  ],
  'external-link': [
    'M15 3h6v6',
    'M10 14 21 3',
    'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
  ],
  x: [
    'M18 6 6 18',
    'm6 6 12 12',
  ],
  'chevrons-up-down': [
    'm7 15 5 5 5-5',
    'm7 9 5-5 5 5',
  ],
  'chevrons-down-up': [
    'm7 20 5-5 5 5',
    'm7 4 5 5 5-5',
  ],
  copy: [
    'M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z',
    'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2',
  ],
  'arrow-up': [
    'm5 12 7-7 7 7',
    'M12 19V5',
  ],
  'arrow-down': [
    'M12 5v14',
    'm19 12-7 7-7-7',
  ],
  'trash-2': [
    'M3 6h18',
    'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6',
    'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2',
    'M10 11v6',
    'M14 11v6',
  ],
  plus: [
    'M5 12h14',
    'M12 5v14',
  ],
  shuffle: [
    'M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22',
    'm18 2 4 4-4 4',
    'M2 6h1.9c1.5 0 2.9.9 3.6 2.2',
    'M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8',
    'm18 14 4 4-4 4',
  ],
  save: [
    'M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7',
    'M7 3v4a1 1 0 0 0 1 1h7',
  ],
  'file-plus': [
    'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z',
    'M14 2v4a2 2 0 0 0 2 2h4',
    'M9 15h6',
    'M12 12v6',
  ],
  'undo-2': [
    'M9 14 4 9l5-5',
    'M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11',
  ],
  'redo-2': [
    'm15 14 5-5-5-5',
    'M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13',
  ],
  'folder-plus': [
    'M12 10v6',
    'M9 13h6',
    'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
  ],
  pencil: [
    'M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z',
    'm15 5 4 4',
  ],
  download: [
    'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
    'M7 10l5 5 5-5',
    'M12 15V3',
  ],
  upload: [
    'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4',
    'M17 8l-5-5-5 5',
    'M12 3v12',
  ],
  'folder-down': [
    'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
    'M12 10v6',
    'm15 13-3 3-3-3',
  ],
  'folder-up': [
    'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z',
    'M12 10v6',
    'm9 13 3-3 3 3',
  ],
  sparkles: [
    'm12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z',
  ],
  'move-vertical': [
    'M12 2v20',
    'm17 7-5-5-5 5',
    'm7 17 5 5 5-5',
  ],
  camera: [
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z',
    'M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  ],
};

/**
 * Create a Lucide-style 16px stroke-1.75 inline `<svg class="ui-icon">` element.
 * Falls back to `doc.createElement` when `createElementNS` is unavailable in minimal test doubles.
 */
export function createStudioIconSvg(doc: Document, name: StudioIconName): SVGSVGElement | null {
  if (!doc) return null;
  const createSvgEl = (tag: string): Element | null => {
    if (typeof doc.createElementNS === 'function') {
      return doc.createElementNS(SVG_NS, tag);
    }
    if (typeof doc.createElement === 'function') {
      return doc.createElement(tag);
    }
    return null;
  };

  const svg = createSvgEl('svg');
  if (!svg) return null;

  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('data-icon', name);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  for (const d of STUDIO_ICON_PATHS[name]) {
    const path = createSvgEl('path');
    if (path) {
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
  }

  return svg as SVGSVGElement;
}

/**
 * Attach or remove an inline Studio SVG icon inside a Tweakpane button (`.tp-btnv_b`) or element.
 * Inserts before `.tp-btnv_t` so plain-text `btn.title` updates remain intact.
 */
export function attachButtonIcon(elementOrButton: unknown, name: StudioIconName, show = true): void {
  if (!elementOrButton || typeof elementOrButton !== 'object') return;
  const obj = elementOrButton as { element?: unknown };
  const el = (obj.element ?? elementOrButton) as HTMLElement | null;
  if (!el || typeof el !== 'object') return;

  const btnEl = (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('.tp-btnv_b') : null) ?? el;
  if (!btnEl || typeof btnEl !== 'object') return;

  const existing = typeof btnEl.querySelectorAll === 'function'
    ? Array.from(btnEl.querySelectorAll('.ui-icon'))
    : [];
  for (const node of existing) {
    if (node.getAttribute?.('data-icon') === name) {
      if (typeof (node as HTMLElement).remove === 'function') {
        (node as HTMLElement).remove();
      } else if (typeof btnEl.removeChild === 'function') {
        btnEl.removeChild(node);
      }
    }
  }

  if (!show) return;

  const doc = btnEl.ownerDocument ?? el.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (!doc) return;

  const icon = createStudioIconSvg(doc, name);
  if (!icon) return;

  const textEl = typeof btnEl.querySelector === 'function' ? btnEl.querySelector('.tp-btnv_t') : null;
  if (textEl && typeof (textEl as HTMLElement).before === 'function') {
    (textEl as HTMLElement).before(icon);
  } else if (typeof btnEl.insertBefore === 'function') {
    btnEl.insertBefore(icon, btnEl.firstChild ?? null);
  } else if (typeof btnEl.prepend === 'function') {
    btnEl.prepend(icon);
  } else if (btnEl.firstChild && typeof (btnEl.firstChild as HTMLElement).before === 'function') {
    (btnEl.firstChild as HTMLElement).before(icon);
  } else if (typeof btnEl.appendChild === 'function') {
    btnEl.appendChild(icon);
  }
}

/**
 * Turn a Tweakpane button (`.tp-btnv`) or native `<button>` into a compact icon-only button
 * while preserving Tweakpane's `btn.title`, `aria-label`, and `title` tooltip.
 */
export function attachIconOnlyButton(
  elementOrButton: unknown,
  iconName: StudioIconName,
  ariaLabel: string,
  tooltip?: string,
): void {
  if (!elementOrButton || typeof elementOrButton !== 'object') return;
  const obj = elementOrButton as { element?: unknown };
  const el = (obj.element ?? elementOrButton) as HTMLElement | null;
  if (!el || typeof el !== 'object') return;

  attachButtonIcon(elementOrButton, iconName, true);

  const btnEl = (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('.tp-btnv_b') : null) ?? el;
  el.classList?.add?.('studio-icon-only');
  btnEl.classList?.add?.('studio-icon-btn');

  const resolvedTitle = tooltip ?? ariaLabel;
  btnEl.setAttribute?.('aria-label', ariaLabel);
  btnEl.setAttribute?.('title', resolvedTitle);
  (btnEl as { title?: string }).title = resolvedTitle;
}

/**
 * Turn a Tweakpane button (`.tp-btnv`) or native `<button>` into a compact icon + short label button
 * while preserving Tweakpane's `btn.title`, `aria-label`, and `title` tooltip.
 */
export function attachIconAndLabelButton(
  elementOrButton: unknown,
  iconName: StudioIconName | null,
  visibleLabel: string,
  ariaLabel: string,
  tooltip?: string,
): void {
  if (!elementOrButton || typeof elementOrButton !== 'object') return;
  const obj = elementOrButton as { element?: unknown };
  const el = (obj.element ?? elementOrButton) as HTMLElement | null;
  if (!el || typeof el !== 'object') return;

  const btnEl = (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('.tp-btnv_b') : null) ?? el;
  if (!btnEl || typeof btnEl !== 'object') return;

  el.classList?.remove?.('studio-icon-only');
  el.classList?.add?.('studio-icon-label');
  btnEl.classList?.add?.('studio-icon-btn');

  if (typeof btnEl.querySelectorAll === 'function') {
    for (const node of Array.from(btnEl.querySelectorAll('.ui-icon, .studio-btn-label'))) {
      if (typeof (node as HTMLElement).remove === 'function') {
        (node as HTMLElement).remove();
      } else if (typeof btnEl.removeChild === 'function') {
        btnEl.removeChild(node);
      }
    }
  }

  const doc = btnEl.ownerDocument ?? el.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  const textEl = typeof btnEl.querySelector === 'function' ? btnEl.querySelector<HTMLElement>('.tp-btnv_t') : null;
  const icon = iconName && doc ? createStudioIconSvg(doc, iconName) : null;

  if (textEl) {
    textEl.textContent = visibleLabel;
    if (icon) {
      if (typeof textEl.before === 'function') {
        textEl.before(icon);
      } else if (typeof btnEl.insertBefore === 'function') {
        btnEl.insertBefore(icon, textEl);
      }
    }
  } else if (doc) {
    const labelEl = doc.createElement('span');
    labelEl.className = 'studio-btn-label';
    labelEl.textContent = visibleLabel;
    if (typeof btnEl.replaceChildren === 'function') {
      if (icon) btnEl.replaceChildren(icon, labelEl);
      else btnEl.replaceChildren(labelEl);
    } else {
      btnEl.textContent = '';
      if (icon && typeof btnEl.appendChild === 'function') {
        btnEl.appendChild(icon);
      }
      if (typeof btnEl.appendChild === 'function') {
        btnEl.appendChild(labelEl);
      }
    }
  } else {
    btnEl.textContent = visibleLabel;
  }

  const resolvedTitle = tooltip ?? ariaLabel;
  btnEl.setAttribute?.('aria-label', ariaLabel);
  btnEl.setAttribute?.('title', resolvedTitle);
  (btnEl as { title?: string }).title = resolvedTitle;
}

/** Update only the visible label span inside an icon+label button without clobbering Tweakpane's `btn.title`. */
export function updateButtonVisibleLabel(elementOrButton: unknown, visibleLabel: string): void {
  if (!elementOrButton || typeof elementOrButton !== 'object') return;
  const obj = elementOrButton as { element?: unknown };
  const el = (obj.element ?? elementOrButton) as HTMLElement | null;
  if (!el || typeof el !== 'object') return;
  const btnEl = (typeof el.querySelector === 'function' ? el.querySelector<HTMLElement>('.tp-btnv_b') : null) ?? el;
  const labelEl =
    typeof btnEl.querySelector === 'function'
      ? (btnEl.querySelector<HTMLElement>('.tp-btnv_t') ?? btnEl.querySelector<HTMLElement>('.studio-btn-label'))
      : null;
  if (labelEl) {
    labelEl.textContent = visibleLabel;
  }
}

export function getAdminActionLabel(isAdmin: boolean): string {
  return isAdmin ? EXIT_ADMIN_LABEL : ADMIN_ACCESS_LABEL;
}

/** BroadcastChannel name used by the Worker /admin page and the SPA to announce a verified login. */
export const ADMIN_AUTH_CHANNEL = 'mv-admin-auth';
/** localStorage key written with the JSON signal so the opener gets a `storage` event. */
export const ADMIN_AUTH_STORAGE_KEY = 'mv.adminAuthSignal';
/** Max wait for the cookie-already-valid check before opening the popup. */
export const ADMIN_PRECHECK_TIMEOUT_MS = 1500;
/** Interval for re-checking Cloudflare Access while the login popup is open. */
export const ADMIN_POPUP_POLL_MS = 2000;
/** Overall limit for the login popup flow. */
export const ADMIN_POPUP_TIMEOUT_MS = 120000;
export const ADMIN_CANCELLED_ERROR = 'Authentication cancelled or not completed.';
export const ADMIN_TIMED_OUT_ERROR = 'Login timed out';

export const SYSTEM_SUBFOLDER_OPTIONS: Record<string, SystemSubfolder> = {
  [SYSTEM_SUBFOLDER_LABELS.showcase]: 'showcase',
  [SYSTEM_SUBFOLDER_LABELS.flagship]: 'flagship',
  [SYSTEM_SUBFOLDER_LABELS.classics]: 'classics',
};

/**
 * True when a value is the verified admin login signal `{ type: 'mv-admin-authenticated', verified: true }`.
 */
export function isVerifiedAdminSignal(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return v.type === 'mv-admin-authenticated' && v.verified === true;
}

function parseJsonSafely(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Render or remove the gold administrator badge in the studio header/container.
 */
export function renderAdminBadge(container: HTMLElement, isAdmin: boolean): HTMLElement | null {
  if (!container) return null;
  const doc = container.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;

  const head = container.querySelector<HTMLElement>('.studio-head') ?? container;
  let badge = head.querySelector<HTMLElement>('.studio-admin-badge');

  if (isAdmin) {
    if (!badge) {
      badge = doc.createElement('span');
      badge.className = 'studio-admin-badge';
      badge.setAttribute('role', 'status');

      const actions = head.querySelector('.studio-head-actions');
      const closeBtn = head.querySelector('#studio-close');
      if (actions && typeof actions.before === 'function') {
        actions.before(badge);
      } else if (closeBtn && typeof closeBtn.before === 'function') {
        closeBtn.before(badge);
      } else {
        head.append(badge);
      }
    } else {
      badge.hidden = false;
    }

    const icon = createStudioIconSvg(doc, 'crown');
    const textNode = typeof doc.createTextNode === 'function'
      ? doc.createTextNode(ADMIN_BADGE_LABEL)
      : ADMIN_BADGE_LABEL;
    if (typeof badge.replaceChildren === 'function') {
      if (icon) badge.replaceChildren(icon, textNode);
      else badge.replaceChildren(textNode);
    } else {
      badge.textContent = '';
      if (icon && typeof badge.appendChild === 'function') {
        badge.appendChild(icon);
      }
      if (typeof badge.append === 'function') {
        badge.append(textNode);
      } else if (typeof badge.appendChild === 'function' && typeof textNode !== 'string') {
        badge.appendChild(textNode);
      } else {
        badge.textContent = ADMIN_BADGE_LABEL;
      }
    }
    return badge;
  } else {
    if (badge) {
      if (typeof badge.remove === 'function') {
        badge.remove();
      } else {
        badge.hidden = true;
      }
    }
    return null;
  }
}

/** Ask the gateway whether the Cloudflare Access session is valid. Never throws. */
async function checkAccessSafely(adminGateway: IAdminGateway): Promise<boolean> {
  try {
    if (typeof adminGateway.checkCloudflareAccess === 'function') {
      if (await adminGateway.checkCloudflareAccess()) return true;
    }
  } catch {
    // treat as not verified
  }
  return adminGateway.isAdmin();
}

/** Run the access check, but resolve false if it takes longer than `ms`. */
function checkAccessWithTimeout(adminGateway: IAdminGateway, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  return Promise.race([checkAccessSafely(adminGateway), timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/**
 * Wait for the /admin login popup to finish. The popup's COOP header makes `popup.closed`
 * read true while it is still open, so closure alone never cancels the login.
 */
function waitForAdminPopup(
  adminGateway: IAdminGateway,
  popup: Window,
): Promise<{ success: boolean; error?: string }> {
  return new Promise((resolve) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: BroadcastChannel | null = null;
    let inflight: Promise<boolean> | null = null;

    const cleanup = () => {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (timeoutTimer !== null) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('message', onMessage);
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('focus', onFocus);
      }
      if (channel !== null) {
        try {
          channel.close();
        } catch {
          // ignore
        }
        channel = null;
      }
    };

    const settle = (result: { success: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(result);
    };

    const succeed = () => {
      if (settled) return;
      try {
        popup.close?.();
      } catch {
        // ignore
      }
      showToast(`Admin Mode: ${adminGateway.getState().adminEmail || 'Verified'}`);
      settle({ success: true });
    };

    // Overlapping checks share one in-flight promise.
    const check = (): Promise<boolean> => {
      if (inflight === null) {
        inflight = checkAccessSafely(adminGateway).finally(() => {
          inflight = null;
        });
      }
      return inflight;
    };

    // A signal (or poll) only triggers a server-side check; it never grants admin by itself.
    const verifyAndSucceed = () => {
      if (settled) return;
      void check().then((ok) => {
        if (ok) succeed();
      });
    };

    const onFocus = () => {
      if (settled) return;
      void check().then((ok) => {
        if (settled) return;
        if (ok) {
          succeed();
          return;
        }
        if (popup.closed === true) {
          settle({ success: false, error: ADMIN_CANCELLED_ERROR });
        }
      });
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data === 'cf-login-success' || isVerifiedAdminSignal(event.data)) {
        verifyAndSucceed();
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== ADMIN_AUTH_STORAGE_KEY || !event.newValue) return;
      if (isVerifiedAdminSignal(parseJsonSafely(event.newValue))) {
        verifyAndSucceed();
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(ADMIN_AUTH_CHANNEL);
        channel.onmessage = (event: MessageEvent) => {
          if (isVerifiedAdminSignal(event.data)) verifyAndSucceed();
        };
      } catch {
        channel = null;
      }
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('message', onMessage);
      window.addEventListener('storage', onStorage);
      window.addEventListener('focus', onFocus);
    }

    timeoutTimer = setTimeout(() => {
      settle({ success: false, error: ADMIN_TIMED_OUT_ERROR });
    }, ADMIN_POPUP_TIMEOUT_MS);
    pollTimer = setInterval(verifyAndSucceed, ADMIN_POPUP_POLL_MS);
  });
}

/**
 * Log in to administrator mode via Cloudflare Access gate (/admin).
 */
export async function promptAdminLogin(
  adminGateway: IAdminGateway,
  _promptFn?: (msg: string, defaultVal?: string) => string | null,
  navigateFn?: (url: string) => void,
): Promise<{ success: boolean; error?: string }> {
  if (adminGateway.isAdmin()) {
    return { success: true };
  }

  // Local dev check (strictly localhost or 127.0.0.1 or test environment)
  const isLocalOrTest =
    typeof window === 'undefined' ||
    !window.location?.hostname ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '';

  if (isLocalOrTest) {
    // 1. Check if already authenticated with Cloudflare Access edge identity
    if (typeof adminGateway.checkCloudflareAccess === 'function') {
      const verified = await adminGateway.checkCloudflareAccess();
      if (verified) {
        showToast(`Admin Mode: ${adminGateway.getState().adminEmail || 'Verified'}`);
        return { success: true };
      }
    }

    // 2. No local passkey: Cloudflare Access is the only admin route.
    showToast('Admin sign-in needs Cloudflare Access (open /admin on the deployed site).');
    return { success: false, error: 'Cloudflare Access required' };
  }

  // 3. Production flow (!isLocalOrTest)
  if (typeof navigateFn === 'function') {
    if (typeof adminGateway.checkCloudflareAccess === 'function') {
      const verified = await adminGateway.checkCloudflareAccess();
      if (verified) {
        showToast(`Admin Mode: ${adminGateway.getState().adminEmail || 'Verified'}`);
        return { success: true };
      }
    }
    try {
      sessionStorage.setItem('mv.returnToStudio', 'true');
    } catch {
      // ignore storage errors
    }
    showToast('Redirecting to Cloudflare Access login...');
    navigateFn('/admin');
    return { success: false, error: 'Redirecting to Cloudflare Access...' };
  }

  if (typeof window !== 'undefined') {
    // Already signed in (valid Cloudflare Access cookie): no popup needed.
    if (await checkAccessWithTimeout(adminGateway, ADMIN_PRECHECK_TIMEOUT_MS)) {
      showToast(`Admin Mode: ${adminGateway.getState().adminEmail || 'Verified'}`);
      return { success: true };
    }

    let popup: Window | null = null;
    if (typeof window.open === 'function') {
      const width = 520;
      const height = 680;
      const left =
        typeof window.screenX === 'number' && typeof window.outerWidth === 'number'
          ? Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2))
          : 100;
      const top =
        typeof window.screenY === 'number' && typeof window.outerHeight === 'number'
          ? Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2))
          : 100;
      popup = window.open(
        '/admin?popup=1',
        'mv-cf-access',
        `popup,width=${width},height=${height},left=${left},top=${top}`,
      );
    }

    if (popup) {
      return waitForAdminPopup(adminGateway, popup);
    }

    // Popup blocked or unavailable: check existing session first, then fall back to top-level navigation
    if (
      typeof adminGateway.checkCloudflareAccess === 'function' &&
      (await adminGateway.checkCloudflareAccess())
    ) {
      showToast(`Admin Mode: ${adminGateway.getState().adminEmail || 'Verified'}`);
      return { success: true };
    }

    try {
      sessionStorage.setItem('mv.returnToStudio', 'true');
    } catch {
      // ignore storage errors
    }
    showToast('Redirecting to Cloudflare Access login...');
    if (window.location) {
      window.location.href = '/admin';
    }
    return { success: false, error: 'Redirecting to Cloudflare Access...' };
  }

  return { success: false, error: 'Redirecting to Cloudflare Access...' };
}

/**
 * Exit administrator mode and clear active admin credentials.
 */
export function adminLogout(adminGateway: IAdminGateway): void {
  adminGateway.logout();
  showToast('Exited Admin Mode');
}

function hasRemoteSync(session: PresetSession): boolean {
  const s = session as unknown as {
    hasRemoteWriter?: () => boolean;
    getRemoteWriter?: () => unknown;
  };
  if (typeof s.hasRemoteWriter === 'function') return Boolean(s.hasRemoteWriter());
  if (typeof s.getRemoteWriter === 'function') return Boolean(s.getRemoteWriter());
  return false;
}

function runAdminMutation<T>(
  session: PresetSession,
  op: 'save' | 'delete',
  getId: (res: T) => string,
  mutate: () => T,
  messages: {
    pending: string;
    remoteSuccess: string;
    offline: string;
  },
): T {
  const hasRemote = hasRemoteSync(session);
  const sub = (session as unknown as {
    subscribeRemoteResult?: (fn: (r: RemotePresetResult) => void) => () => void;
  }).subscribeRemoteResult;

  let expectedId: string | null = null;
  let unsub: (() => void) | undefined;
  if (hasRemote && typeof sub === 'function') {
    unsub = sub.call(session, (result: RemotePresetResult) => {
      if (result.op !== op) return;
      if (expectedId !== null && result.id !== expectedId) return;
      unsub?.();
      if (result.success) {
        showToast(messages.remoteSuccess);
      } else {
        showToast(`Remote sync failed: ${result.error || 'unknown error'}`);
      }
    });
  }

  let res: T;
  try {
    res = mutate();
    expectedId = getId(res);
  } catch (err) {
    unsub?.();
    throw err;
  }

  if (!hasRemote) {
    showToast(messages.offline);
  } else if (typeof sub === 'function') {
    showToast(messages.pending);
  } else {
    showToast(messages.remoteSuccess);
  }
  return res;
}

/**
 * Save working copy of a system preset remotely and propagate changes.
 */
export function saveSystemPresetAction(session: PresetSession, id: string): void {
  runAdminMutation(
    session,
    'save',
    () => id,
    () => session.saveSystemPreset(id),
    {
      pending: 'Saving system preset…',
      remoteSuccess: 'System preset saved remotely',
      offline: 'System preset saved locally (remote sync offline)',
    },
  );
}

/**
 * Delete a system preset remotely and locally.
 */
export function deleteSystemPresetAction(session: PresetSession, id: string): void {
  runAdminMutation(
    session,
    'delete',
    () => id,
    () => session.removeSystemPreset(id),
    {
      pending: 'Removing system preset…',
      remoteSuccess: 'System preset removed remotely',
      offline: 'System preset removed locally (remote sync offline)',
    },
  );
}

/**
 * Move a system preset to a different system subfolder and sync remotely.
 */
export function setSystemPresetSubfolderAction(
  session: PresetSession,
  id: string,
  subfolder: SystemSubfolder,
): void {
  const label = SYSTEM_SUBFOLDER_LABELS[subfolder] ?? subfolder;
  runAdminMutation(
    session,
    'save',
    () => id,
    () => session.setSystemPresetSubfolder(id, subfolder),
    {
      pending: `Moving to ${label}…`,
      remoteSuccess: `Moved to ${label} remotely`,
      offline: `Moved to ${label} locally (remote sync offline)`,
    },
  );
}

/**
 * Promote a user preset to a system preset in the chosen system subfolder.
 */
export function promoteUserPresetAction(
  session: PresetSession,
  userId: string,
  promptFn: (msg: string, defaultVal?: string) => string | null = (msg, d) => {
    if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
      return window.prompt(msg, d);
    }
    if (typeof globalThis !== 'undefined' && typeof (globalThis as any).prompt === 'function') {
      return (globalThis as any).prompt(msg, d);
    }
    return null;
  },
): string | null {
  const input = promptFn(
    'Promote to System Subfolder ("showcase", "flagship", or "classics"):',
    'classics',
  );
  if (input === null) return null;
  const clean = input.trim().toLowerCase();
  const subfolder: SystemSubfolder =
    clean === 'showcase' || clean === 'flagship' || clean === 'classics'
      ? clean
      : 'classics';

  return runAdminMutation(
    session,
    'save',
    (newId) => newId,
    () => session.promoteToSystemPreset(userId, subfolder),
    {
      pending: 'Promoting to system preset…',
      remoteSuccess: 'Promoted to system preset remotely',
      offline: 'Promoted to system preset locally (remote sync offline)',
    },
  );
}
