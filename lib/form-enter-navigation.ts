/** Shared Enter → next field behavior for PMS forms. */

/** Fields Enter should move between (excludes icon/clear buttons inside controls). */
const FIELD_SELECTOR = [
  'input:not([type="hidden"]):not([disabled])',
  "select:not([disabled])",
  "textarea:not([disabled])",
].join(", ");

function isVisible(el: HTMLElement): boolean {
  if (el.getAttribute("aria-hidden") === "true") return false;
  const style = window.getComputedStyle(el);
  if (style.visibility === "hidden" || style.display === "none") return false;
  return el.getClientRects().length > 0;
}

export function getNavigationRoot(el: Element): Element {
  const dialog = el.closest('[role="dialog"]');
  if (dialog) return dialog;

  const form = el.closest("form");
  if (form) return form;

  const main = el.closest("main");
  if (main) return main;

  return document.body;
}

export function isEnterNavigationTarget(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.closest('[data-enter-nav="off"]')) return false;
  if (el.closest('[data-search-select-open="true"]')) return false;
  if (el.isContentEditable) return false;

  if (el instanceof HTMLTextAreaElement) return false;

  if (el instanceof HTMLInputElement) {
    const type = (el.type || "text").toLowerCase();
    if (["hidden", "submit", "button", "reset", "file", "checkbox", "radio", "color"].includes(type)) {
      return false;
    }
    if (el.disabled || el.readOnly) return false;
    return true;
  }

  if (el instanceof HTMLSelectElement) return !el.disabled;

  return false;
}

function isNavigableField(node: HTMLElement): boolean {
  if (node.tabIndex < 0) return false;
  if (!isVisible(node)) return false;

  if (node instanceof HTMLInputElement) {
    if (node.readOnly) return false;
    const type = (node.type || "text").toLowerCase();
    if (["hidden", "submit", "button", "reset", "file", "checkbox", "radio", "color"].includes(type)) {
      return false;
    }
    return true;
  }

  if (node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement) {
    return true;
  }

  return false;
}

export function getFocusableElements(root: Element): HTMLElement[] {
  const nodes = root.querySelectorAll(FIELD_SELECTOR);
  const list: HTMLElement[] = [];

  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;
    if (!isNavigableField(node)) continue;
    list.push(node);
  }

  return list;
}

export function focusNextField(current: HTMLElement): boolean {
  const root = getNavigationRoot(current);
  const focusables = getFocusableElements(root);
  const idx = focusables.indexOf(current);

  if (idx < 0) return false;
  if (idx >= focusables.length - 1) return false;

  const next = focusables[idx + 1];
  next.focus();

  if (
    next instanceof HTMLInputElement &&
    ["text", "tel", "email", "search", "url", "number"].includes(next.type)
  ) {
    try {
      next.select();
    } catch {
      /* ignore */
    }
  }

  return true;
}

export function handleDocumentEnterKeydown(event: KeyboardEvent): void {
  if (event.key !== "Enter") return;
  if (event.defaultPrevented) return;
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.isComposing) return;

  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (!isEnterNavigationTarget(target)) return;

  const moved = focusNextField(target);
  if (!moved) return;

  event.preventDefault();
  event.stopPropagation();
}