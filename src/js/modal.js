(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  /**
   * Create/edit dialog for a single ToDo. Save, archive, and delete handlers
   * are injected by the app and may throw to keep the dialog open with an error.
   */
  class TodoModal {
    #root;
    #handlers;
    #trap;
    #active = null;
    #lastFocused = null;
    #overlay = null;
    #modal = null;
    #form = null;
    #busy = false;
    #busyButton = null;

    constructor({ root, onSave, onDelete, onArchive }) {
      this.#root = root;
      this.#handlers = { onSave, onDelete, onArchive };
      this.#trap = new TT.FocusTrap({
        onEscape: () => this.close(),
        isLocked: () => this.#busy,
      });
    }

    get isOpen() {
      return this.#active !== null;
    }

    openCreate() {
      this.#open('create', null, {
        title: '',
        description: '',
        notes: '',
        status: TT.DEFAULT_STATUS,
      });
    }

    openEdit({ todo, index }) {
      this.#open('edit', index, {
        title: todo.title,
        description: todo.description,
        notes: todo.notes ?? '',
        status: todo.status,
      });
    }

    close() {
      if (!this.#active) return;
      this.#busy = false;
      this.#busyButton = null;
      this.#trap.detach();
      document.body.classList.remove('modal-open');
      this.#root.innerHTML = '';
      this.#active = null;
      this.#overlay = null;
      this.#modal = null;
      this.#form = null;

      const preferred = this.#lastFocused;
      this.#lastFocused = null;
      const fallback = document.querySelector('.tab[aria-selected="true"]');
      if (preferred && document.contains(preferred) && typeof preferred.focus === 'function') {
        preferred.focus({ preventScroll: true });
      } else if (fallback) {
        fallback.focus({ preventScroll: true });
      }
    }

    #open(mode, index, todo) {
      if (this.#active) this.close();

      this.#lastFocused = document.activeElement;
      this.#active = { mode, index };
      this.#root.innerHTML = buildMarkup(mode, todo);
      this.#overlay = this.#root.querySelector('[data-modal-overlay]');
      this.#modal = this.#root.querySelector('.modal');
      this.#form = this.#root.querySelector('.todo-form');
      this.#busy = false;
      this.#busyButton = null;

      this.#form.addEventListener('submit', (event) => this.#handleSubmit(event));
      this.#form.addEventListener('click', (event) => this.#handleActionClick(event));
      this.#form.addEventListener('input', (event) => this.#handleFieldInput(event));
      this.#form.addEventListener('change', (event) => this.#handleFieldChange(event));
      this.#form.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          this.#form.requestSubmit();
        }
      });
      this.#modal.addEventListener('click', (event) => {
        const actionButton = event.target.closest('[data-modal-action]');
        if (!actionButton) return;
        const action = actionButton.dataset.modalAction;
        if (action === 'close' || action === 'cancel') this.#requestClose();
      });
      this.#overlay.addEventListener('mousedown', (event) => {
        if (event.button === 0 && event.target === this.#overlay) this.#requestClose();
      });

      this.#trap.attach(this.#modal);
      document.body.classList.add('modal-open');

      this.#updateCounts();
      this.#syncArchiveButton();
      const titleInput = this.#form.elements.title;
      titleInput.focus();
      const end = titleInput.value.length;
      try {
        titleInput.setSelectionRange(end, end);
      } catch {
        /* Some input types do not support selection ranges. */
      }
    }

    #requestClose() {
      if (this.#busy) return;
      this.close();
    }

    #handleActionClick(event) {
      const actionButton = event.target.closest('[data-modal-action]');
      if (!actionButton) return;
      const action = actionButton.dataset.modalAction;
      if (action === 'delete') this.#handleDelete();
      else if (action === 'archive') this.#handleArchive();
    }

    #handleFieldInput(event) {
      const field = event.target.name;
      if (!field) return;
      this.#clearFieldError(field);
      if (field === 'title' || field === 'description' || field === 'notes') {
        this.#updateCounts();
      }
    }

    #handleFieldChange(event) {
      if (event.target.name !== 'status') return;
      this.#clearFieldError('status');
      this.#syncArchiveButton();
    }

    async #handleSubmit(event) {
      event.preventDefault();
      if (this.#busy || !this.#active) return;

      const isEdit = this.#active.mode === 'edit';
      const statusField = this.#form.elements.status;
      const values = {
        title: this.#form.elements.title.value,
        description: this.#form.elements.description.value,
        notes: this.#form.elements.notes.value,
        status: isEdit && statusField ? statusField.value : TT.DEFAULT_STATUS,
      };

      const result = TT.validateDraft(values, { includeStatus: isEdit });
      this.#showErrors(result.errors);
      if (!result.valid) return;

      this.#clearFormError();
      this.#setBusy(true, this.#form.querySelector('[data-modal-action="save"]'));
      try {
        await this.#handlers.onSave(result.values, this.#activeContext());
        this.close();
      } catch (error) {
        this.#setBusy(false);
        this.#showFormError(error?.message || 'Could not save this ToDo.');
      }
    }

    async #handleDelete() {
      if (this.#busy || this.#active?.mode !== 'edit') return;
      const button = this.#form.querySelector('[data-modal-action="delete"]');
      this.#clearFormError();
      this.#setBusy(true, button);
      try {
        await this.#handlers.onDelete(this.#activeContext());
        this.close();
      } catch (error) {
        this.#setBusy(false);
        this.#showFormError(error?.message || 'Could not delete this ToDo.');
      }
    }

    async #handleArchive() {
      if (this.#busy || this.#active?.mode !== 'edit') return;
      const status = this.#form.elements.status?.value;
      if (status !== TT.DONE_STATUS) {
        this.#showFormError('Move this ToDo to Done before archiving it.');
        return;
      }
      const button = this.#form.querySelector('[data-modal-action="archive"]');
      this.#clearFormError();
      this.#setBusy(true, button);
      try {
        await this.#handlers.onArchive(this.#activeContext());
        this.close();
      } catch (error) {
        this.#setBusy(false);
        this.#showFormError(error?.message || 'Could not archive this ToDo.');
      }
    }

    #activeContext() {
      return { mode: this.#active.mode, index: this.#active.index };
    }

    #setBusy(busy, activeButton = null) {
      this.#busy = busy;
      if (this.#busyButton) {
        this.#busyButton.classList.remove('is-loading');
        this.#busyButton = null;
      }

      this.#modal.classList.toggle('is-busy', busy);
      this.#modal.setAttribute('aria-busy', String(busy));

      for (const control of this.#modal.querySelectorAll('button, input, textarea, select')) {
        control.disabled = busy;
      }

      if (busy && activeButton) {
        this.#busyButton = activeButton;
        activeButton.classList.add('is-loading');
        activeButton.disabled = true;
      }

      if (!busy) {
        this.#syncArchiveButton();
        // The header close button lives outside the form; it was re-enabled above.
      }
    }

    #syncArchiveButton() {
      const button = this.#modal?.querySelector('[data-modal-action="archive"]');
      if (!button) return;
      const statusField = this.#form?.elements.status;
      const canArchive = !this.#busy && statusField?.value === TT.DONE_STATUS;
      button.disabled = !canArchive;
      button.title = canArchive ? 'Archive this ToDo' : 'Only ToDos with status Done can be archived';
    }

    #updateCounts() {
      const fields = [
        ['title', TT.LIMITS.title],
        ['description', TT.LIMITS.description],
        ['notes', TT.LIMITS.notes],
      ];
      for (const [field, limit] of fields) {
        const control = this.#form.elements[field];
        const counter = this.#form.querySelector(`[data-count-for="${field}"]`);
        if (control && counter) counter.textContent = `${control.value.length} / ${limit}`;
      }
    }

    #showErrors(errors) {
      this.#clearErrors();
      let firstInvalid = null;
      for (const [field, message] of Object.entries(errors)) {
        const errorElement = this.#form.querySelector(`[data-error-for="${field}"]`);
        const control = this.#form.elements[field];
        if (errorElement) {
          errorElement.textContent = message;
          errorElement.hidden = false;
        }
        if (control) {
          control.setAttribute('aria-invalid', 'true');
          if (!firstInvalid) firstInvalid = control;
        }
      }
      if (firstInvalid) firstInvalid.focus();
    }

    #clearErrors() {
      for (const errorElement of this.#form.querySelectorAll('[data-error-for]')) {
        errorElement.textContent = '';
        errorElement.hidden = true;
      }
      for (const control of this.#form.querySelectorAll('[aria-invalid]')) {
        control.removeAttribute('aria-invalid');
      }
    }

    #clearFieldError(field) {
      const errorElement = this.#form.querySelector(`[data-error-for="${field}"]`);
      const control = this.#form.elements[field];
      if (errorElement) {
        errorElement.textContent = '';
        errorElement.hidden = true;
      }
      if (control) control.removeAttribute('aria-invalid');
    }

    #showFormError(message) {
      const errorElement = this.#form.querySelector('[data-form-error]');
      if (!errorElement) return;
      errorElement.textContent = message;
      errorElement.hidden = false;
    }

    #clearFormError() {
      const errorElement = this.#form?.querySelector('[data-form-error]');
      if (!errorElement) return;
      errorElement.textContent = '';
      errorElement.hidden = true;
    }
  }

  function buildMarkup(mode, todo) {
    const { STATUSES, DEFAULT_STATUS, DONE_STATUS, LIMITS, escapeHtml, statusSlug, icons } = TT;
    const isEdit = mode === 'edit';
    const archiveDisabled = todo.status === DONE_STATUS ? '' : 'disabled';

    const statusField = isEdit
      ? `
        <div class="field">
          <label class="field-label" for="todo-status">Status</label>
          <div class="select-wrap">
            <select id="todo-status" name="status">
              ${STATUSES.map(
                (status) =>
                  `<option value="${escapeHtml(status)}"${status === todo.status ? ' selected' : ''}>${escapeHtml(status)}</option>`,
              ).join('')}
            </select>
          </div>
          <p class="field-error" id="status-error" data-error-for="status" hidden></p>
        </div>`
      : `
        <div class="field">
          <span class="field-label" id="todo-status-label">Status</span>
          <div class="status-readonly" aria-labelledby="todo-status-label">
            <span class="status-pill status-${statusSlug(DEFAULT_STATUS)}">${escapeHtml(DEFAULT_STATUS)}</span>
            <span class="hint">New ToDos always start in To Do.</span>
          </div>
        </div>`;

    const dangerActions = isEdit
      ? `
        <div class="modal-footer-left">
          <button type="button" class="btn btn-danger-ghost" data-modal-action="delete">
            ${icons.trash}<span>Delete</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-modal-action="archive"
            ${archiveDisabled}
            title="${todo.status === DONE_STATUS ? 'Archive this ToDo' : 'Only ToDos with status Done can be archived'}"
          >
            ${icons.archive}<span>Archive</span>
          </button>
        </div>`
      : '';

    return `
      <div class="modal-overlay" data-modal-overlay>
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="todo-modal-title"
          tabindex="-1"
        >
          <header class="modal-header">
            <div>
              <p class="modal-eyebrow">${isEdit ? 'ToDo details' : 'Create'}</p>
              <h2 id="todo-modal-title">${isEdit ? 'Edit ToDo' : 'New ToDo'}</h2>
            </div>
            <button type="button" class="icon-btn modal-close" data-modal-action="close" aria-label="Close dialog">
              ${icons.close}
            </button>
          </header>

          <form class="todo-form" novalidate>
            <div class="field">
              <div class="field-label-row">
                <label class="field-label" for="todo-title">Title <span class="required-mark" aria-hidden="true">*</span></label>
                <span class="char-count" data-count-for="title" aria-hidden="true">0 / ${LIMITS.title}</span>
              </div>
              <input
                id="todo-title"
                name="title"
                type="text"
                maxlength="${LIMITS.title}"
                autocomplete="off"
                placeholder="What needs to be done?"
                required
                aria-describedby="title-error"
                value="${escapeHtml(todo.title)}"
              />
              <p class="field-error" id="title-error" data-error-for="title" hidden></p>
            </div>

            <div class="field">
              <div class="field-label-row">
                <label class="field-label" for="todo-description">Description <span class="required-mark" aria-hidden="true">*</span></label>
                <span class="char-count" data-count-for="description" aria-hidden="true">0 / ${LIMITS.description}</span>
              </div>
              <textarea
                id="todo-description"
                name="description"
                rows="5"
                maxlength="${LIMITS.description}"
                placeholder="Add details, context, or next steps…"
                required
                aria-describedby="description-error"
              >${escapeHtml(todo.description)}</textarea>
              <p class="field-error" id="description-error" data-error-for="description" hidden></p>
            </div>

            <div class="field">
              <div class="field-label-row">
                <label class="field-label" for="todo-notes">Notes</label>
                <span class="char-count" data-count-for="notes" aria-hidden="true">0 / ${LIMITS.notes}</span>
              </div>
              <textarea
                id="todo-notes"
                name="notes"
                rows="4"
                maxlength="${LIMITS.notes}"
                placeholder="Optional notes, links, or reminders…"
                aria-describedby="notes-error"
              >${escapeHtml(todo.notes)}</textarea>
              <p class="field-error" id="notes-error" data-error-for="notes" hidden></p>
            </div>

            ${statusField}

            <p class="form-error" data-form-error role="alert" hidden></p>

            <footer class="modal-footer">
              ${dangerActions}
              <div class="modal-footer-right">
                <button type="button" class="btn btn-secondary" data-modal-action="cancel">Cancel</button>
                <button type="submit" class="btn btn-primary" data-modal-action="save">
                  ${isEdit ? 'Save Changes' : 'Save ToDo'}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </div>`;
  }

  TT.TodoModal = TodoModal;
})(typeof globalThis !== 'undefined' ? globalThis : window);
