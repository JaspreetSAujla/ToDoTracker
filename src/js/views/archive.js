(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});
  const { statusSlug, escapeHtml, pluralize, icons, statusPill } = TT;

  function renderArchivedItem(todo, index) {
    const slug = statusSlug(todo.status);
    return `
      <li class="archive-item">
        <div class="archive-item-main">
          <div class="archive-item-top">
            <h3>${escapeHtml(todo.title)}</h3>
            ${statusPill(todo.status, slug)}
          </div>
          <p>${escapeHtml(todo.description)}</p>
        </div>
        <div class="archive-actions">
          <button class="btn btn-secondary btn-sm" type="button" data-action="restore" data-index="${index}">
            ${icons.restore}<span>Restore</span>
          </button>
          <button class="btn btn-danger-ghost btn-sm" type="button" data-action="delete-archived" data-index="${index}">
            ${icons.trash}<span>Delete</span>
          </button>
        </div>
      </li>`;
  }

  /** Render the archived ToDos tab. */
  function renderArchive(container, archived) {
    const exportName = TT.exportFileName('archived', 'json');
    if (archived.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon">${icons.archive}</span>
          <h2>Nothing archived yet</h2>
          <p>
            When a ToDo in the <strong>Done</strong> column is archived, it moves here.
            Archived ToDos are saved in this browser and can be exported as
            <code>${exportName}</code>.
          </p>
        </div>`;
      return;
    }

    container.innerHTML = `
      <header class="archive-head">
        <div>
          <h2>Archived ToDos</h2>
          <p>
            ${pluralize(archived.length, 'archived ToDo')} saved in this browser. Use
            <strong>Import / Export</strong> to download them as <code>${exportName}</code>.
          </p>
        </div>
      </header>
      <ul class="archive-list">
        ${archived.map((todo, index) => renderArchivedItem(todo, index)).join('')}
      </ul>`;
  }

  TT.renderArchive = renderArchive;
})(typeof globalThis !== 'undefined' ? globalThis : window);
