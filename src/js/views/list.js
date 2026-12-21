(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});
  const { STATUSES, statusSlug, escapeHtml, groupByStatus, statusPill } = TT;

  function renderRow({ todo, index }) {
    const slug = statusSlug(todo.status);
    return `
      <li class="list-row-item">
        <button
          class="list-row"
          type="button"
          data-index="${index}"
          aria-label="Open ToDo: ${escapeHtml(todo.title)}"
        >
          <span class="list-row-main">
            <span class="list-row-title">${escapeHtml(todo.title)}</span>
            <span class="list-row-desc">${escapeHtml(todo.description)}</span>
          </span>
          ${statusPill(todo.status, slug)}
        </button>
      </li>`;
  }

  /** Render the list view, grouped under the same four status headings. */
  function renderList(container, todos) {
    const groups = groupByStatus(todos);
    container.innerHTML = STATUSES.map((status) => {
      const slug = statusSlug(status);
      const items = groups[status];
      const body = items.length
        ? `<ul class="list-rows">${items.map(renderRow).join('')}</ul>`
        : `<p class="list-empty">No ToDos in this section.</p>`;

      return `
        <section class="list-section status-${slug}" data-status="${escapeHtml(status)}" aria-labelledby="list-heading-${slug}">
          <header class="list-section-head">
            <div class="column-title">
              <span class="status-dot" aria-hidden="true"></span>
              <h2 id="list-heading-${slug}">${escapeHtml(status)}</h2>
            </div>
            <span class="column-count" aria-label="${items.length} ToDos">${items.length}</span>
          </header>
          ${body}
        </section>`;
    }).join('');
  }

  TT.renderList = renderList;
})(typeof globalThis !== 'undefined' ? globalThis : window);
