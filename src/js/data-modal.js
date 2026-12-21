(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  /** Trigger a browser download for a JSON text file. */
  function downloadTextFile(filename, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  function buildMarkup() {
    const { icons } = TT;
    return `
      <div class="modal-overlay" data-data-overlay>
        <div
          class="modal data-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="data-modal-title"
          tabindex="-1"
        >
          <header class="modal-header">
            <div>
              <p class="modal-eyebrow">Saved in this browser</p>
              <h2 id="data-modal-title">Import &amp; Export</h2>
            </div>
            <button type="button" class="icon-btn modal-close" data-data-action="close" aria-label="Close dialog">
              ${icons.close}
            </button>
          </header>

          <div class="data-modal-body">
            <p class="data-intro">
              Your ToDos are saved automatically in this browser on this device. Export them to keep
              backups as JSON files for <code>./toDos/</code>, or import files to bring them into this browser.
            </p>

            <section class="data-section" aria-labelledby="data-export-title">
              <div class="data-section-head">
                <h3 id="data-export-title">Export</h3>
                <p class="data-hint">Downloads a JSON file in the same format the app imports.</p>
              </div>
              <div class="data-export-list">
                <div class="data-card">
                  <div class="data-card-text">
                    <p class="data-card-title">Current ToDos</p>
                    <p class="data-card-meta">
                      <code>current_todos.json</code> · <span data-count="current">0 ToDos</span>
                    </p>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-data-action="export-current">
                    ${icons.download}<span>Export</span>
                  </button>
                </div>
                <div class="data-card">
                  <div class="data-card-text">
                    <p class="data-card-title">Archived ToDos</p>
                    <p class="data-card-meta">
                      <code>archived_todos.json</code> · <span data-count="archived">0 ToDos</span>
                    </p>
                  </div>
                  <button type="button" class="btn btn-secondary btn-sm" data-data-action="export-archived">
                    ${icons.download}<span>Export</span>
                  </button>
                </div>
              </div>
            </section>

            <section class="data-section" aria-labelledby="data-import-title">
              <div class="data-section-head">
                <h3 id="data-import-title">Import</h3>
                <p class="data-hint">
                  Choose <code>current_todos.json</code> and/or <code>archived_todos.json</code>.
                  Importing replaces the matching list currently in this browser.
                </p>
              </div>
              <div class="import-control">
                <input
                  type="file"
                  id="data-import-input"
                  class="file-input"
                  accept=".json,application/json"
                  multiple
                  aria-describedby="data-import-help"
                />
                <label for="data-import-input" class="btn btn-secondary">
                  ${icons.upload}<span>Choose JSON files</span>
                </label>
                <span class="data-hint" id="data-import-help">Select one or both files.</span>
              </div>
              <p class="form-error" data-import-error role="alert" hidden></p>
              <div class="import-review" data-import-review hidden>
                <p class="import-review-title">Ready to import</p>
                <ul class="import-review-list" data-import-summary></ul>
                <div class="import-review-actions">
                  <button type="button" class="btn btn-secondary" data-data-action="cancel-import">Cancel</button>
                  <button type="button" class="btn btn-primary" data-data-action="confirm-import">Replace &amp; Import</button>
                </div>
              </div>
            </section>

            <p class="data-status" data-data-status role="status" tabindex="-1" hidden></p>
          </div>
        </div>
      </div>`;
  }

  /**
   * Import/Export dialog. Exports the current state as current_todos.json and
   * archived_todos.json, and imports validated JSON files with a confirmation
   * step before replacing anything.
   */
  class DataModal {
    #root;
    #handlers;
    #trap;
    #isOpen = false;
    #session = 0;
    #lastFocused = null;
    #pending = null;

    constructor({ root, getState, onImport, notify }) {
      this.#root = root;
      this.#handlers = {
        getState,
        onImport,
        notify: notify ?? (() => {}),
      };
      this.#trap = new TT.FocusTrap({ onEscape: () => this.close() });
    }

    get isOpen() {
      return this.#isOpen;
    }

    open(trigger = null) {
      if (this.#isOpen) return;
      this.#lastFocused = trigger ?? document.activeElement;
      this.#isOpen = true;
      this.#session += 1;
      this.#pending = null;
      this.#root.innerHTML = buildMarkup();

      const modal = this.#root.querySelector('.data-modal');
      const overlay = this.#root.querySelector('[data-data-overlay]');
      const input = this.#root.querySelector('#data-import-input');

      input.addEventListener('change', () => this.#handleFilesSelected());
      modal.addEventListener('click', (event) => this.#handleClick(event));
      overlay.addEventListener('mousedown', (event) => {
        if (event.button === 0 && event.target === overlay) this.close();
      });

      this.#trap.attach(modal);
      document.body.classList.add('modal-open');
      this.#updateCounts();
      modal.focus({ preventScroll: true });
    }

    close() {
      if (!this.#isOpen) return;
      this.#session += 1;
      this.#isOpen = false;
      this.#pending = null;
      this.#trap.detach();
      document.body.classList.remove('modal-open');
      this.#root.innerHTML = '';

      const preferred = this.#lastFocused;
      this.#lastFocused = null;
      if (preferred && document.contains(preferred) && typeof preferred.focus === 'function') {
        preferred.focus({ preventScroll: true });
      }
    }

    #handleClick(event) {
      const button = event.target.closest('[data-data-action]');
      if (!button) return;
      const action = button.dataset.dataAction;
      if (action === 'close') this.close();
      else if (action === 'export-current') this.#export('current');
      else if (action === 'export-archived') this.#export('archived');
      else if (action === 'cancel-import') this.#cancelImport();
      else if (action === 'confirm-import') this.#confirmImport();
    }

    #updateCounts() {
      const state = this.#handlers.getState();
      const current = this.#root.querySelector('[data-count="current"]');
      const archived = this.#root.querySelector('[data-count="archived"]');
      if (current) current.textContent = TT.pluralize(state.todos.length, 'ToDo');
      if (archived) archived.textContent = TT.pluralize(state.archived.length, 'ToDo');
    }

    #export(target) {
      const state = this.#handlers.getState();
      const list = target === 'current' ? state.todos : state.archived;
      const filename = TT.EXPORT_FILE_NAMES[target];
      downloadTextFile(filename, TT.serializeTodos(list));

      const message = `Exported ${filename} (${TT.pluralize(list.length, 'ToDo')}).`;
      this.#clearImportError();
      this.#setStatus(message, 'saved');
      this.#handlers.notify(message, { tone: 'success' });
    }

    async #handleFilesSelected() {
      const input = this.#root.querySelector('#data-import-input');
      const files = [...(input?.files ?? [])];
      if (input) input.value = '';
      if (files.length === 0) return;

      this.#clearImportError();
      this.#setStatus('');
      this.#setPending(null);
      const session = this.#session;

      try {
        if (files.length > 2) {
          throw new Error('Choose at most two files: current_todos.json and archived_todos.json.');
        }

        const targets = new Set();
        for (const file of files) {
          const target = TT.importTargetForFile(file.name);
          if (!target) {
            throw new Error(`“${file.name}” is not a current_todos.json or archived_todos.json file.`);
          }
          if (targets.has(target)) {
            throw new Error('Choose only one current_todos.json and one archived_todos.json at a time.');
          }
          targets.add(target);
        }

        const entries = { current: null, archived: null };
        const limitMb = Math.round(TT.MAX_IMPORT_BYTES / (1024 * 1024));
        for (const file of files) {
          const target = TT.importTargetForFile(file.name);
          if (file.size > TT.MAX_IMPORT_BYTES) {
            throw new Error(`“${file.name}” is larger than the ${limitMb} MB import limit.`);
          }
          let text;
          try {
            text = await file.text();
          } catch {
            throw new Error(`Could not read “${file.name}”.`);
          }
          if (session !== this.#session) return;

          const parsed = TT.parseTodosJson(text, {
            archived: target === 'archived',
            sourceName: file.name,
          });
          entries[target] = { target, name: file.name, text, count: parsed.length };
        }

        if (session !== this.#session) return;
        this.#setPending(entries);
      } catch (error) {
        if (session !== this.#session) return;
        this.#setPending(null);
        this.#showImportError(error?.message || 'Could not read those files.');
      }
    }

    #setPending(entries) {
      this.#pending =
        entries && (entries.current || entries.archived)
          ? { current: entries.current ?? null, archived: entries.archived ?? null }
          : null;

      const review = this.#root.querySelector('[data-import-review]');
      const summary = this.#root.querySelector('[data-import-summary]');
      if (!review || !summary) return;

      if (!this.#pending) {
        review.hidden = true;
        summary.innerHTML = '';
        return;
      }

      const state = this.#handlers.getState();
      summary.innerHTML = ['current', 'archived']
        .map((target) => {
          const entry = this.#pending[target];
          if (!entry) return '';
          const label = target === 'current' ? 'Current ToDos' : 'Archived ToDos';
          const existing = target === 'current' ? state.todos.length : state.archived.length;
          return `<li><strong>${TT.escapeHtml(entry.name)}</strong> — ${label}: ${TT.pluralize(entry.count, 'ToDo')}, replacing ${existing} currently in this browser.</li>`;
        })
        .join('');
      review.hidden = false;
      review.querySelector('[data-data-action="confirm-import"]')?.focus({ preventScroll: true });
    }

    #cancelImport() {
      this.#clearImportError();
      this.#setStatus('');
      this.#setPending(null);
      this.#root.querySelector('#data-import-input')?.focus({ preventScroll: true });
    }

    #confirmImport() {
      const pending = this.#pending;
      if (!pending) return;

      const entries = {};
      for (const target of ['current', 'archived']) {
        if (pending[target]) {
          entries[target] = { name: pending[target].name, text: pending[target].text };
        }
      }

      this.#clearImportError();
      this.#setStatus('');
      try {
        const counts = this.#handlers.onImport(entries);
        this.#setPending(null);
        this.#updateCounts();

        const parts = [];
        if (entries.current) parts.push(TT.pluralize(counts.todos, 'current ToDo'));
        if (entries.archived) parts.push(TT.pluralize(counts.archived, 'archived ToDo'));
        const message = `Imported ${parts.join(' and ')}.`;
        this.#setStatus(message, 'saved');
        this.#handlers.notify(message, { tone: 'success' });
        this.#root.querySelector('[data-data-status]')?.focus({ preventScroll: true });
      } catch (error) {
        this.#showImportError(error?.message || 'Could not import those files.');
      }
    }

    #showImportError(message) {
      const element = this.#root.querySelector('[data-import-error]');
      if (!element) return;
      element.textContent = message;
      element.hidden = false;
    }

    #clearImportError() {
      const element = this.#root.querySelector('[data-import-error]');
      if (!element) return;
      element.textContent = '';
      element.hidden = true;
    }

    #setStatus(message, tone = '') {
      const element = this.#root.querySelector('[data-data-status]');
      if (!element) return;
      element.textContent = message;
      element.hidden = !message;
      if (tone) element.dataset.tone = tone;
      else delete element.dataset.tone;
    }
  }

  TT.DataModal = DataModal;
})(typeof globalThis !== 'undefined' ? globalThis : window);
