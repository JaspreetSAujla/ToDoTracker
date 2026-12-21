(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});
  const MAX_VISIBLE = 3;

  /**
   * Lightweight toast stack. Toasts are plain text (never HTML) and dismiss
   * themselves after a short delay.
   */
  function createToaster(root) {
    return {
      show(message, { tone = 'info', duration = 3400 } = {}) {
        while (root.children.length >= MAX_VISIBLE) {
          root.firstElementChild?.remove();
        }

        const toast = document.createElement('div');
        toast.className = `toast toast--${tone}`;
        toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');

        const marker = document.createElement('span');
        marker.className = 'toast-marker';
        marker.setAttribute('aria-hidden', 'true');
        marker.textContent = tone === 'error' ? '!' : tone === 'success' ? '✓' : 'i';

        const text = document.createElement('span');
        text.className = 'toast-text';
        text.textContent = message;

        const dismiss = document.createElement('button');
        dismiss.type = 'button';
        dismiss.className = 'toast-dismiss';
        dismiss.setAttribute('aria-label', 'Dismiss notification');
        dismiss.textContent = '×';

        toast.append(marker, text, dismiss);
        root.append(toast);

        let timer = null;
        let removed = false;
        const remove = () => {
          if (removed) return;
          removed = true;
          clearTimeout(timer);
          toast.classList.add('is-leaving');
          setTimeout(() => toast.remove(), 180);
        };

        dismiss.addEventListener('click', remove);
        timer = setTimeout(remove, duration);
        return remove;
      },
    };
  }

  TT.createToaster = createToaster;
})(typeof globalThis !== 'undefined' ? globalThis : window);
