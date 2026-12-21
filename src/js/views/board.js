(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});
  const { STATUSES, statusSlug, escapeHtml, groupByStatus, pluralize, icons, statusPill } = TT;

  function renderCard({ todo, index }) {
    const slug = statusSlug(todo.status);
    return `
      <article
        class="card status-${slug}"
        draggable="true"
        data-index="${index}"
        data-status="${escapeHtml(todo.status)}"
        tabindex="0"
        role="button"
        aria-label="Open ToDo: ${escapeHtml(todo.title)}"
      >
        <div class="card-head">
          <h3 class="card-title">${escapeHtml(todo.title)}</h3>
          <span class="drag-handle" aria-hidden="true">${icons.grip}</span>
        </div>
        <p class="card-desc">${escapeHtml(todo.description)}</p>
        <footer class="card-foot">
          ${statusPill(todo.status, slug)}
          <span class="card-open-hint">Open details</span>
        </footer>
      </article>`;
  }

  function renderColumn(status, items) {
    const slug = statusSlug(status);
    const countLabel = pluralize(items.length, 'ToDo');
    const body = items.length
      ? items.map(renderCard).join('')
      : `<div class="column-empty">
           <span class="column-empty-title">No ToDos</span>
           <span class="column-empty-sub">Drag a card here to move it.</span>
         </div>`;

    return `
      <section
        class="column status-${slug}"
        data-status="${escapeHtml(status)}"
        aria-label="${escapeHtml(status)} column, ${countLabel}. Drop cards here to change status."
      >
        <header class="column-head">
          <div class="column-title">
            <span class="status-dot" aria-hidden="true"></span>
            <h2>${escapeHtml(status)}</h2>
          </div>
          <span class="column-count" aria-hidden="true">${items.length}</span>
        </header>
        <div class="column-body" data-dropzone>
          ${body}
        </div>
      </section>`;
  }

  /** Render the four-column table/board view into the container. */
  function renderBoard(container, todos) {
    const groups = groupByStatus(todos);
    container.innerHTML = STATUSES.map((status) => renderColumn(status, groups[status])).join('');
  }

  TT.renderBoard = renderBoard;
})(typeof globalThis !== 'undefined' ? globalThis : window);
