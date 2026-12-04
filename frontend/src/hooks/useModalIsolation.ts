import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'object',
  'embed',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

interface SavedElementState {
  element: HTMLElement;
  hadInert: boolean;
  previousAriaHidden: string | null;
  previousPointerEvents: string;
  previousUserSelect: string;
}

interface GlobalLockSnapshot {
  htmlOverflow: string;
  htmlOverscroll: string;
  bodyOverflow: string;
  bodyOverscroll: string;
  bodyPaddingRight: string;
  backgroundStates: SavedElementState[];
}

let activeModalCount = 0;
let lockSnapshot: GlobalLockSnapshot | null = null;
const activePortalHosts = new Set<HTMLElement>();

function isElementVisible(el: HTMLElement): boolean {
  if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  const style = window.getComputedStyle(el);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && isElementVisible(el)
  );
}

function setInert(el: HTMLElement, value: boolean) {
  if (value) {
    el.setAttribute('inert', '');
  } else {
    el.removeAttribute('inert');
  }
  if ('inert' in el) {
    (el as HTMLElement & { inert: boolean }).inert = value;
  }
}

function acquireBackgroundLock(portalHost: HTMLElement | null) {
  if (portalHost) {
    activePortalHosts.add(portalHost);
  }

  activeModalCount += 1;
  if (activeModalCount > 1) {
    // Se um novo portal abrir enquanto outro já está ativo, garante que apenas o novo host fique interativo
    if (portalHost) {
      setInert(portalHost, false);
      portalHost.removeAttribute('aria-hidden');
    }
    return;
  }

  const docEl = document.documentElement;
  const body = document.body;
  const scrollbarWidth = Math.max(0, window.innerWidth - docEl.clientWidth);

  const backgroundStates: SavedElementState[] = [];
  Array.from(body.children).forEach((child) => {
    if (!(child instanceof HTMLElement)) return;
    if (activePortalHosts.has(child)) return;
    if (child.dataset.modalPortal === 'true') return;

    const hadInert = child.hasAttribute('inert');
    const previousAriaHidden = child.getAttribute('aria-hidden');
    const previousPointerEvents = child.style.pointerEvents;
    const previousUserSelect = child.style.userSelect;

    backgroundStates.push({
      element: child,
      hadInert,
      previousAriaHidden,
      previousPointerEvents,
      previousUserSelect,
    });

    setInert(child, true);
    child.setAttribute('aria-hidden', 'true');
    child.style.pointerEvents = 'none';
    child.style.userSelect = 'none';
  });

  lockSnapshot = {
    htmlOverflow: docEl.style.overflow,
    htmlOverscroll: docEl.style.overscrollBehavior,
    bodyOverflow: body.style.overflow,
    bodyOverscroll: body.style.overscrollBehavior,
    bodyPaddingRight: body.style.paddingRight,
    backgroundStates,
  };

  docEl.style.overflow = 'hidden';
  docEl.style.overscrollBehavior = 'none';
  body.style.overflow = 'hidden';
  body.style.overscrollBehavior = 'none';

  if (scrollbarWidth > 0) {
    const computedPadding = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.paddingRight = `${computedPadding + scrollbarWidth}px`;
  }
}

function releaseBackgroundLock(portalHost: HTMLElement | null) {
  if (portalHost) {
    activePortalHosts.delete(portalHost);
  }

  activeModalCount = Math.max(0, activeModalCount - 1);
  if (activeModalCount > 0 || !lockSnapshot) return;

  const docEl = document.documentElement;
  const body = document.body;

  docEl.style.overflow = lockSnapshot.htmlOverflow;
  docEl.style.overscrollBehavior = lockSnapshot.htmlOverscroll;
  body.style.overflow = lockSnapshot.bodyOverflow;
  body.style.overscrollBehavior = lockSnapshot.bodyOverscroll;
  body.style.paddingRight = lockSnapshot.bodyPaddingRight;

  for (const saved of lockSnapshot.backgroundStates) {
    setInert(saved.element, saved.hadInert);
    if (saved.previousAriaHidden === null) {
      saved.element.removeAttribute('aria-hidden');
    } else {
      saved.element.setAttribute('aria-hidden', saved.previousAriaHidden);
    }
    saved.element.style.pointerEvents = saved.previousPointerEvents;
    saved.element.style.userSelect = saved.previousUserSelect;
  }

  lockSnapshot = null;
}

/**
 * Isola completamente o modal/sheet do restante da página:
 * - Desabilita interações em segundo plano (`inert`, `aria-hidden`, `pointer-events: none` e trava de scroll no body/html).
 * - Mantém foco preso dentro da janela (`Tab` / `Shift+Tab`) e restaura o foco original ao fechar.
 * - Não fecha o modal em cliques externos nem em `Escape` (saída estritamente por botões).
 */
export function useModalIsolation(
  open: boolean,
  dialogRef: RefObject<HTMLElement | null>,
  portalHostRef: RefObject<HTMLElement | null>
) {
  useEffect(() => {
    if (!open) return;

    const previousActive =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const portalHost = portalHostRef.current;

    acquireBackgroundLock(portalHost);

    // Move o foco para dentro do modal sem causar rolagem indesejada
    const focusTimer = window.requestAnimationFrame(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      if (!dialog.contains(document.activeElement)) {
        dialog.focus({ preventScroll: true });
      }
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusables = getFocusableElements(dialog);
      if (focusables.length === 0) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    function handleFocusIn(event: FocusEvent) {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const target = event.target as Node | null;
      if (target && !dialog.contains(target)) {
        const focusables = getFocusableElements(dialog);
        (focusables[0] ?? dialog).focus({ preventScroll: true });
      }
    }

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocusIn, true);

    return () => {
      window.cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocusIn, true);
      releaseBackgroundLock(portalHost);

      if (previousActive && document.contains(previousActive)) {
        previousActive.focus({ preventScroll: true });
      }
    };
  }, [open, dialogRef, portalHostRef]);
}
