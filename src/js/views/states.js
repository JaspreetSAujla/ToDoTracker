(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  function renderLoading(container, label = 'Loading your ToDos…') {
    container.innerHTML = `
      <div class="state-panel" role="status">
        <span class="spinner" aria-hidden="true"></span>
        <p>${TT.escapeHtml(label)}</p>
      </div>`;
  }

  function renderLoadError(container, error) {
    const message =
      typeof error === 'string' ? error : error?.message || 'Unable to load your ToDos.';
    const canReset = Boolean(error && typeof error === 'object' && error.canReset);
    container.innerHTML = `
      <div class="state-panel state-panel--error" role="alert">
        <span class="state-icon">${TT.icons.alert}</span>
        <h2>Couldn’t load your ToDos</h2>
        <p>${TT.escapeHtml(message)}</p>
        <div class="state-actions">
          <button class="btn btn-primary" type="button" data-action="retry">Try again</button>
          ${
            canReset
              ? '<button class="btn btn-danger-ghost" type="button" data-action="reset-storage">Reset saved data</button>'
              : ''
          }
        </div>
      </div>`;
  }

  TT.renderLoading = renderLoading;
  TT.renderLoadError = renderLoadError;
})(typeof globalThis !== 'undefined' ? globalThis : window);
