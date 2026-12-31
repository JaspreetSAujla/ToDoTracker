(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  const IMPORT_FORMATS = Object.freeze({
    json: Object.freeze({
      label: 'JSON',
      ext: 'json',
      accept: '.json,application/json',
      mime: 'application/json',
    }),
    csv: Object.freeze({
      label: 'CSV',
      ext: 'csv',
      accept: '.csv,text/csv',
      mime: 'text/csv;charset=utf-8',
    }),
  });

  function formatInfo(format) {
    return IMPORT_FORMATS[format] ?? IMPORT_FORMATS.json;
  }

  /** Trigger a browser download for a text file. */
  function downloadTextFile(filename, text, mimeType = 'application/json') {
    const blob = new Blob([text], { type: mimeType });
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

  function buildExportCard({ target, title, fileNames }) {
    const { icons } = TT;
    const jsonName = fileNames.json[target];
    const csvName = fileNames.csv[target];
    const menuId = `export-${target}-menu`;
    const action = `export-${target}`;
    return `
      <div class="data-card">
        <div class="data-card-text">
          <p class="data-card-title">${title}</p>
          <p class="data-card-meta">
            <code>${jsonName}</code> or <code>${csvName}</code> · <span data-count="${target}">0 ToDos</span>
          </p>
        </div>
        <div class="dropdown" data-dropdown>
          <button
            type="button"
            class="btn btn-secondary btn-sm dropdown-toggle"
            data-dropdown-toggle
            aria-haspopup="menu"
            aria-expanded="false"
            aria-controls="${menuId}"
          >
            ${icons.download}<span>Export</span>${icons.chevronDown}
          </button>
          <div
            class="dropdown-menu"
            id="${menuId}"
            role="menu"
            aria-label="Export ${title} as"
            data-dropdown-menu
            hidden
          >
            <button
              type="button"
              class="dropdown-item"
              role="menuitem"
              data-data-action="${action}"
              data-format="json"
            >
              <span class="dropdown-item-title">JSON</span>
              <span class="dropdown-item-hint">${jsonName}</span>
            </button>
            <button
              type="button"
              class="dropdown-item"
              role="menuitem"
              data-data-action="${action}"
              data-format="csv"
            >
              <span class="dropdown-item-title">CSV</span>
              <span class="dropdown-item-hint">${csvName}</span>
            </button>
          </div>
        </div>
      </div>`;
  }

  function buildMarkup() {
    const { icons } = TT;
    const fileNames = TT.getExportFileNames();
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
              backups as JSON or CSV files for <code>./toDos/</code>, or import files to bring them into this browser.
            </p>

            <section class="data-section" aria-labelledby="data-export-title">
              <div class="data-section-head">
                <h3 id="data-export-title">Export</h3>
                <p class="data-hint">Pick JSON or CSV in the dropdown. Both use the same ToDo format the app imports.</p>
              </div>
              <div class="data-export-list">
                ${buildExportCard({ target: 'current', title: 'Current ToDos', fileNames })}
                ${buildExportCard({ target: 'archived', title: 'Archived ToDos', fileNames })}
              </div>
            </section>

            <section class="data-section" aria-labelledby="data-import-title">
              <div class="data-section-head">
                <h3 id="data-import-title">Import</h3>
                <p class="data-hint">
                  Pick JSON or CSV in the dropdown, then select <code>current_todos</code> and/or
                  <code>archived_todos</code> files (with or without the date suffix). Importing replaces
                  the matching list currently in this browser.
                </p>
              </div>
              <div class="import-control">
                <div class="dropdown" data-dropdown="import">
                  <button
                    type="button"
                    class="btn btn-secondary dropdown-toggle"
                    data-import-toggle
                    data-dropdown-toggle
                    aria-haspopup="menu"
                    aria-expanded="false"
                    aria-controls="data-import-menu"
                  >
                    ${icons.upload}<span>Import</span>${icons.chevronDown}
                  </button>
                  <div
                    class="dropdown-menu"
                    id="data-import-menu"
                    role="menu"
                    aria-label="Import file format"
                    data-dropdown-menu
                    hidden
                  >
                    <button
                      type="button"
                      class="dropdown-item"
                      role="menuitem"
                      data-data-action="import-format"
                      data-format="json"
                    >
                      <span class="dropdown-item-title">JSON files</span>
                      <span class="dropdown-item-hint">.json</span>
                    </button>
                    <button
                      type="button"
                      class="dropdown-item"
                      role="menuitem"
                      data-data-action="import-format"
                      data-format="csv"
                    >
                      <span class="dropdown-item-title">CSV files</span>
                      <span class="dropdown-item-hint">.csv</span>
                    </button>
                  </div>
                </div>
                <input
                  type="file"
                  id="data-import-input"
                  class="file-input"
                  accept=".json,application/json"
                  multiple
                  aria-label="Choose files to import"
                  aria-describedby="data-import-help"
                />
                <span class="data-hint" id="data-import-help">Select one or both JSON or CSV files.</span>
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
   * Import/Export dialog. Exports the current state as current_todos and
   * archived_todos files in JSON or CSV, and imports validated files with a
   * confirmation step before replacing anything.
   */
  class DataModal {
    #root;
    #handlers;
    #trap;
    #isOpen = false;
    #session = 0;
    #lastFocused = null;
    #pending = null;
    #importFormat = 'json';

    constructor({ root, getState, onImport, notify }) {
      this.#root = root;
      this.#handlers = {
        getState,
        onImport,
        notify: notify ?? (() => {}),
      };
      this.#trap = new TT.FocusTrap({
        onEscape: () => {
          if (this.#hasOpenMenu()) {
            this.#closeMenus({ restoreFocus: true });
            return;
          }
          this.close();
        },
      });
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
      this.#importFormat = 'json';
      this.#root.innerHTML = buildMarkup();

      const modal = this.#root.querySelector('.data-modal');
      const overlay = this.#root.querySelector('[data-data-overlay]');
      const input = this.#root.querySelector('#data-import-input');

      input.addEventListener('change', () => this.#handleFilesSelected());
      modal.addEventListener('click', (event) => this.#handleClick(event));
      modal.addEventListener('keydown', (event) => this.#handleKeydown(event));
      modal.addEventListener('focusout', (event) => this.#handleFocusOut(event));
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
      this.#importFormat = 'json';
      this.#trap.detach();
      document.body.classList.remove('modal-open');
      this.#root.innerHTML = '';

      const preferred = this.#lastFocused;
      this.#lastFocused = null;
      if (preferred && document.contains(preferred) && typeof preferred.focus === 'function') {
        preferred.focus({ preventScroll: true });
      }
    }

    #hasOpenMenu() {
      return Boolean(this.#root.querySelector('[data-dropdown-menu]:not([hidden])'));
    }

    #closeMenus({ restoreFocus = false } = {}) {
      let focusTarget = null;
      for (const dropdown of this.#root.querySelectorAll('[data-dropdown]')) {
        const menu = dropdown.querySelector('[data-dropdown-menu]');
        const toggle = dropdown.querySelector('[data-dropdown-toggle]');
        if (!menu || menu.hidden) continue;
        const hadFocus = menu.contains(document.activeElement);
        menu.hidden = true;
        dropdown.classList.remove('is-open');
        toggle?.setAttribute('aria-expanded', 'false');
        if (restoreFocus && hadFocus) focusTarget = toggle;
      }
      if (focusTarget && typeof focusTarget.focus === 'function') {
        focusTarget.focus({ preventScroll: true });
      }
    }

    #toggleMenu(toggle) {
      const dropdown = toggle.closest('[data-dropdown]');
      const menu = dropdown?.querySelector('[data-dropdown-menu]');
      if (!menu) return;
      const willOpen = menu.hidden;
      this.#closeMenus();
      if (!willOpen) return;
      menu.hidden = false;
      dropdown.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    }

    #handleFocusOut(event) {
      const dropdown = event.target.closest?.('[data-dropdown]');
      if (!dropdown) return;
      const next = event.relatedTarget;
      if (!next || dropdown.contains(next)) return;
      this.#closeMenus();
    }

    #handleKeydown(event) {
      const toggle = event.target.closest?.('[data-dropdown-toggle]');
      const menu = event.target.closest?.('[data-dropdown-menu]');
      if (!toggle && !menu) return;

      if (toggle && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const dropdown = toggle.closest('[data-dropdown]');
        const dropdownMenu = dropdown?.querySelector('[data-dropdown-menu]');
        if (dropdownMenu?.hidden) {
          this.#toggleMenu(toggle);
          return;
        }
        const items = [...(dropdownMenu?.querySelectorAll('[role="menuitem"]') ?? [])];
        if (items.length === 0) return;
        (event.key === 'ArrowDown' ? items[0] : items[items.length - 1]).focus();
        return;
      }

      if (!menu) return;
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      if (items.length === 0) return;
      const currentIndex = items.indexOf(document.activeElement);
      let nextIndex = null;
      if (event.key === 'ArrowDown') {
        nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
      } else if (event.key === 'ArrowUp') {
        nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = items.length - 1;
      }
      if (nextIndex === null) return;
      event.preventDefault();
      items[nextIndex].focus({ preventScroll: true });
    }

    #handleClick(event) {
      const toggle = event.target.closest('[data-dropdown-toggle]');
      if (toggle) {
        event.preventDefault();
        this.#toggleMenu(toggle);
        return;
      }

      const button = event.target.closest('[data-data-action]');
      if (!button) {
        if (!event.target.closest('[data-dropdown]')) this.#closeMenus();
        return;
      }

      const action = button.dataset.dataAction;
      if (action === 'export-current' || action === 'export-archived') {
        const target = action === 'export-current' ? 'current' : 'archived';
        const format = button.dataset.format === 'csv' ? 'csv' : 'json';
        this.#closeMenus({ restoreFocus: true });
        this.#export(target, format);
        return;
      }
      if (action === 'import-format') {
        const format = button.dataset.format === 'csv' ? 'csv' : 'json';
        this.#closeMenus({ restoreFocus: true });
        this.#chooseImportFormat(format);
        return;
      }

      if (!button.closest('[data-dropdown]')) this.#closeMenus();
      if (action === 'close') this.close();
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

    #export(target, format) {
      const normalized = IMPORT_FORMATS[format] ? format : 'json';
      const info = formatInfo(normalized);
      const state = this.#handlers.getState();
      const list = target === 'current' ? state.todos : state.archived;
      const filename = TT.exportFileName(target, normalized);
      const text =
        normalized === 'csv' ? TT.serializeTodosCsv(list) : TT.serializeTodos(list);
      downloadTextFile(filename, text, info.mime);

      const message = `Exported ${filename} (${TT.pluralize(list.length, 'ToDo')}).`;
      this.#clearImportError();
      this.#setStatus(message, 'saved');
      this.#handlers.notify(message, { tone: 'success' });
    }

    #chooseImportFormat(format) {
      if (!IMPORT_FORMATS[format]) return;
      this.#importFormat = format;
      const info = formatInfo(format);
      const help = this.#root.querySelector('#data-import-help');
      if (help) help.textContent = `Select one or both ${info.label} files.`;
      const input = this.#root.querySelector('#data-import-input');
      if (!input) return;

      this.#clearImportError();
      this.#setStatus('');
      this.#setPending(null);
      input.accept = info.accept;
      input.value = '';
      input.click();
    }

    async #handleFilesSelected() {
      const input = this.#root.querySelector('#data-import-input');
      const format = IMPORT_FORMATS[this.#importFormat] ? this.#importFormat : 'json';
      const info = formatInfo(format);
      const files = [...(input?.files ?? [])];
      if (input) input.value = '';
      if (files.length === 0) return;

      this.#clearImportError();
      this.#setStatus('');
      this.#setPending(null);
      const session = this.#session;

      try {
        if (files.length > 2) {
          throw new Error(
            `Choose at most two files: current_todos and archived_todos ${info.label} files.`,
          );
        }

        const targets = new Set();
        for (const file of files) {
          const target = TT.importTargetForFile(file.name, format);
          if (!target) {
            throw new Error(
              `“${file.name}” is not a current_todos or archived_todos ${info.label} file.`,
            );
          }
          if (targets.has(target)) {
            throw new Error(
              `Choose only one current_todos and one archived_todos ${info.label} file at a time.`,
            );
          }
          targets.add(target);
        }

        const entries = { current: null, archived: null };
        const limitMb = Math.round(TT.MAX_IMPORT_BYTES / (1024 * 1024));
        for (const file of files) {
          const target = TT.importTargetForFile(file.name, format);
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

          const parsed = TT.parseTodos(text, {
            format,
            archived: target === 'archived',
            sourceName: file.name,
          });
          entries[target] = { target, name: file.name, text, format, count: parsed.length };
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
      this.#root.querySelector('[data-import-toggle]')?.focus({ preventScroll: true });
    }

    #confirmImport() {
      const pending = this.#pending;
      if (!pending) return;

      const entries = {};
      for (const target of ['current', 'archived']) {
        if (pending[target]) {
          entries[target] = {
            name: pending[target].name,
            text: pending[target].text,
            format: pending[target].format,
          };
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
