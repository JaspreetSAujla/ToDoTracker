(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(',');

  /**
   * Keeps keyboard focus inside an open dialog, closes it on Escape, and wraps
   * Tab / Shift+Tab between the first and last focusable controls.
   */
  class FocusTrap {
    #container = null;
    #onEscape;
    #isLocked;
    #handler;

    constructor({ onEscape, isLocked = () => false } = {}) {
      this.#onEscape = onEscape;
      this.#isLocked = isLocked;
      this.#handler = (event) => this.#handleKeyDown(event);
    }

    attach(container) {
      this.detach();
      this.#container = container;
      document.addEventListener('keydown', this.#handler, true);
    }

    detach() {
      document.removeEventListener('keydown', this.#handler, true);
      this.#container = null;
    }

    #handleKeyDown(event) {
      const modal = this.#container;
      if (!modal) return;

      if (event.key === 'Escape') {
        if (this.#isLocked()) return;
        event.preventDefault();
        event.stopPropagation();
        this.#onEscape?.();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = [...modal.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
        (element) => !element.hasAttribute('hidden') && element.getClientRects().length > 0,
      );
      if (focusable.length === 0) {
        event.preventDefault();
        modal.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;

      if (!modal.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  TT.FocusTrap = FocusTrap;
})(typeof globalThis !== 'undefined' ? globalThis : window);
