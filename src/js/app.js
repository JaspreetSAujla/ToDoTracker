(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});
  const {
    TodoStore,
    TodoModal,
    DataModal,
    createToaster,
    createLocalStorageAdapter,
    createMemoryAdapter,
    renderBoard,
    renderList,
    renderArchive,
    renderLoading,
    renderLoadError,
  } = TT;

  const VIEWS = Object.freeze(['table', 'list', 'archive']);

  function byId(id) {
    const element = document.getElementById(id);
    if (!element) throw new Error(`Missing required element #${id}`);
    return element;
  }

  function viewFromHash() {
    const candidate = global.location.hash.replace(/^#/, '');
    return VIEWS.includes(candidate) ? candidate : 'table';
  }

  /**
   * Prefer localStorage. If the browser blocks storage for local files, fall
   * back to an in-memory adapter so the app still works for this session.
   */
  function createStorage() {
    let storage = null;
    try {
      storage = global.localStorage;
    } catch {
      storage = null;
    }
    if (storage) {
      try {
        const adapter = createLocalStorageAdapter(storage);
        adapter.load(); // Probe readability; corrupted data should surface as an error state.
        return adapter;
      } catch (error) {
        if (error?.code === 'STORAGE_CORRUPT') return createLocalStorageAdapter(storage);
      }
    }
    return createMemoryAdapter();
  }

  function init() {
    const elements = {
      board: byId('board'),
      list: byId('list'),
      archive: byId('archive'),
      archiveCount: byId('archive-count'),
      saveStatus: byId('save-status'),
      newButton: byId('new-todo-btn'),
      dataButton: byId('data-btn'),
      main: byId('main'),
      panels: {
        table: byId('panel-table'),
        list: byId('panel-list'),
        archive: byId('panel-archive'),
      },
      tabs: [...document.querySelectorAll('[role="tab"][data-view]')],
    };

    const toaster = createToaster(byId('toast-root'));
    const adapter = createStorage();
    const store = new TodoStore(adapter);
    const savedLabel = adapter.persistent ? 'Saved' : 'Saved for this session';

    let currentView = 'table';
    let loadError = null;
    let saveStatusTimer = null;
    let storageNoticeShown = false;
    const dragState = { index: null };
    let lastDragEndedAt = -Infinity;

    const modal = new TodoModal({
      root: byId('modal-root'),
      onSave: (values, context) => {
        if (context.mode === 'create') {
          persist(() =>
            store.create({
              title: values.title,
              description: values.description,
              notes: values.notes,
            }),
          );
          toaster.show('ToDo created in To Do.', { tone: 'success' });
        } else {
          persist(() => store.update(context.index, values));
          toaster.show('Changes saved.', { tone: 'success' });
        }
      },
      onDelete: (context) => {
        persist(() => store.remove(context.index));
        toaster.show('ToDo deleted.', { tone: 'success' });
      },
      onArchive: (context) => {
        persist(() => store.archive(context.index));
        toaster.show('ToDo archived.', { tone: 'success' });
      },
    });

    const dataModal = new DataModal({
      root: byId('data-modal-root'),
      getState: () => store.state,
      notify: (message, options) => toaster.show(message, options),
      onImport: (entries) => {
        const previousError = loadError;
        loadError = null;
        try {
          return persist(() => store.importData(entries));
        } catch (error) {
          loadError = previousError;
          throw error;
        }
      },
    });

    // ---------------------------------------------------------------- status

    function setSaveStatus(text, tone = '') {
      clearTimeout(saveStatusTimer);
      elements.saveStatus.textContent = text;
      if (tone) elements.saveStatus.dataset.tone = tone;
      else delete elements.saveStatus.dataset.tone;

      if (tone === 'saved') {
        saveStatusTimer = setTimeout(() => {
          if (elements.saveStatus.dataset.tone === 'saved') setSaveStatus('');
        }, 2400);
      }
    }

    function persist(action) {
      try {
        const result = action();
        setSaveStatus(savedLabel, 'saved');
        return result;
      } catch (error) {
        setSaveStatus('Not saved', 'error');
        throw error;
      }
    }

    function runAction(action, successMessage) {
      try {
        persist(action);
        if (successMessage) toaster.show(successMessage, { tone: 'success' });
      } catch (error) {
        toaster.show(error?.message || 'Something went wrong. Please try again.', {
          tone: 'error',
          duration: 6000,
        });
      }
    }

    // ------------------------------------------------------------- rendering

    function render() {
      if (loadError) {
        renderLoadError(elements.board, loadError);
        renderLoadError(elements.list, loadError);
        renderLoadError(elements.archive, loadError);
        updateArchiveBadge(0);
        return;
      }

      if (!store.state.loaded) {
        renderLoading(elements.board);
        renderLoading(elements.list);
        renderLoading(elements.archive);
        return;
      }

      const { todos, archived } = store.state;
      renderBoard(elements.board, todos);
      renderList(elements.list, todos);
      renderArchive(elements.archive, archived);
      updateArchiveBadge(archived.length);
    }

    function updateArchiveBadge(count) {
      elements.archiveCount.hidden = count === 0;
      elements.archiveCount.textContent = String(count);
    }

    function loadData() {
      loadError = null;
      render();
      try {
        store.load();
        if (!adapter.persistent && !storageNoticeShown) {
          storageNoticeShown = true;
          toaster.show(
            'Browser storage is unavailable, so changes last only until this tab closes. Use Import / Export to save your ToDos.',
            { tone: 'error', duration: 9000 },
          );
        }
      } catch (error) {
        loadError = {
          message: error?.message || 'Unable to load your ToDos.',
          canReset: error?.code === 'STORAGE_CORRUPT',
        };
        render();
        toaster.show(loadError.message, { tone: 'error', duration: 6000 });
      }
    }

    function resetSavedData() {
      const confirmed = global.confirm(
        'Delete all ToDos saved in this browser and start fresh? Export them first if you want a backup.',
      );
      if (!confirmed) return;
      try {
        adapter.clear();
        toaster.show('Saved data was reset.', { tone: 'success' });
        loadData();
      } catch (error) {
        toaster.show(error?.message || 'Could not clear saved data.', {
          tone: 'error',
          duration: 6000,
        });
      }
    }

    // ---------------------------------------------------------------- tabs

    function setView(view, { focusTab = false, updateUrl = true } = {}) {
      if (!VIEWS.includes(view)) view = 'table';
      currentView = view;

      for (const tab of elements.tabs) {
        const selected = tab.dataset.view === view;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        tab.classList.toggle('is-active', selected);
        if (selected && focusTab) tab.focus();
      }
      for (const [name, panel] of Object.entries(elements.panels)) {
        panel.hidden = name !== view;
      }
      if (updateUrl) {
        try {
          global.history.replaceState(null, '', `#${view}`);
        } catch {
          /* Some browsers block history updates for local files. */
        }
      }
    }

    function wireTabs() {
      for (const tab of elements.tabs) {
        tab.addEventListener('click', () => setView(tab.dataset.view));
      }

      const tabList = elements.tabs[0]?.parentElement;
      tabList?.addEventListener('keydown', (event) => {
        const currentIndex = elements.tabs.indexOf(document.activeElement);
        if (currentIndex === -1) return;
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % elements.tabs.length;
        else if (event.key === 'ArrowLeft') {
          nextIndex = (currentIndex - 1 + elements.tabs.length) % elements.tabs.length;
        } else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = elements.tabs.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        setView(elements.tabs[nextIndex].dataset.view, { focusTab: true });
      });

      global.addEventListener('hashchange', () => {
        const next = viewFromHash();
        if (next !== currentView) setView(next, { updateUrl: false });
      });
    }

    // ------------------------------------------------------- board: open/edit

    function openEdit(index) {
      if (modal.isOpen) return;
      const todo = store.state.todos[index];
      if (!todo) {
        toaster.show('That ToDo is no longer on the board.', { tone: 'error' });
        return;
      }
      modal.openEdit({ todo, index });
    }

    function openEditFromElement(element) {
      const index = Number(element.dataset.index);
      if (!Number.isInteger(index) || index < 0) return;
      openEdit(index);
    }

    // ------------------------------------------------------ board: drag & drop

    function clearDropIndicators(container) {
      for (const element of container.querySelectorAll('.is-drop-before, .is-drop-after')) {
        element.classList.remove('is-drop-before', 'is-drop-after');
      }
    }

    function clearDragState() {
      dragState.index = null;
      for (const container of [elements.board, elements.list]) {
        for (const element of container.querySelectorAll(
          '.is-dragging, .is-drop-target, .is-drop-before, .is-drop-after',
        )) {
          element.classList.remove(
            'is-dragging',
            'is-drop-target',
            'is-drop-before',
            'is-drop-after',
          );
        }
      }
    }

    function findDropPosition(zone, itemSelector, clientY, draggedIndex) {
      const items = [...zone.querySelectorAll(itemSelector)].filter(
        (item) => Number(item.dataset.index) !== draggedIndex,
      );
      for (const item of items) {
        const record = item.getBoundingClientRect();
        if (clientY < record.top + record.height / 2) {
          return {
            beforeIndex: Number(item.dataset.index),
            indicator: item,
            placement: 'before',
          };
        }
      }
      const last = items[items.length - 1];
      return {
        beforeIndex: null,
        indicator: last ?? null,
        placement: last ? 'after' : null,
      };
    }

    function wireDragReorder(container, zoneSelector, itemSelector) {
      container.addEventListener('dragstart', (event) => {
        const item = event.target.closest?.(itemSelector);
        if (!item) return;
        const index = Number(item.dataset.index);
        if (!Number.isInteger(index) || index < 0) {
          event.preventDefault();
          return;
        }
        dragState.index = index;
        item.classList.add('is-dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', String(index));
          event.dataTransfer.setData('application/x-todo-index', String(index));
        }
      });

      container.addEventListener('dragend', (event) => {
        const item = event.target.closest?.(itemSelector);
        if (item) item.classList.remove('is-dragging');
        clearDragState();
        lastDragEndedAt = performance.now();
      });

      container.addEventListener('dragover', (event) => {
        if (dragState.index === null) return;
        const zone = event.target.closest?.(zoneSelector);
        if (!zone) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
        for (const other of container.querySelectorAll(`${zoneSelector}.is-drop-target`)) {
          if (other !== zone) other.classList.remove('is-drop-target');
        }
        zone.classList.add('is-drop-target');
        clearDropIndicators(container);
        const position = findDropPosition(zone, itemSelector, event.clientY, dragState.index);
        if (position.indicator) {
          position.indicator.classList.add(
            position.placement === 'before' ? 'is-drop-before' : 'is-drop-after',
          );
        }
      });

      container.addEventListener('dragleave', (event) => {
        const zone = event.target.closest?.(zoneSelector);
        if (!zone) return;
        const next = event.relatedTarget;
        if (!next || !zone.contains(next)) {
          zone.classList.remove('is-drop-target');
          clearDropIndicators(zone);
        }
      });

      container.addEventListener('drop', (event) => {
        if (dragState.index === null) return;
        const zone = event.target.closest?.(zoneSelector);
        if (!zone) return;
        event.preventDefault();

        let index = dragState.index;
        const transferred = event.dataTransfer?.getData('application/x-todo-index');
        if (transferred !== undefined && transferred !== '') {
          const parsed = Number(transferred);
          if (Number.isInteger(parsed)) index = parsed;
        }
        const targetStatus = zone.dataset.status;
        const position = findDropPosition(zone, itemSelector, event.clientY, index);
        clearDragState();
        lastDragEndedAt = performance.now();

        const todo = store.state.todos[index];
        if (!todo) return;
        const statusChanged = todo.status !== targetStatus;
        runAction(
          () => store.move(index, targetStatus, position.beforeIndex),
          statusChanged ? `Moved to ${targetStatus}.` : null,
        );
      });
    }

    function wireBoard() {
      elements.board.addEventListener('click', (event) => {
        if (performance.now() - lastDragEndedAt < 150) return;
        const card = event.target.closest('.card');
        if (card) openEditFromElement(card);
      });

      elements.board.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const card = event.target.closest('.card');
        if (!card) return;
        event.preventDefault();
        openEditFromElement(card);
      });

      wireDragReorder(elements.board, '.column', '.card');
    }

    function wireList() {
      elements.list.addEventListener('click', (event) => {
        if (performance.now() - lastDragEndedAt < 150) return;
        const row = event.target.closest('.list-row');
        if (row) openEditFromElement(row);
      });

      wireDragReorder(elements.list, '.list-section', '.list-row-item');
    }

    function wireArchive() {
      elements.archive.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const index = Number(button.dataset.index);
        if (!Number.isInteger(index) || index < 0) return;
        const action = button.dataset.action;

        if (action === 'restore') {
          runAction(() => store.restore(index), 'Restored to the Done column.');
        } else if (action === 'delete-archived') {
          runAction(() => store.removeArchived(index), 'Archived ToDo deleted.');
        }
      });
    }

    function wireGlobal() {
      elements.newButton.addEventListener('click', () => modal.openCreate());
      elements.dataButton.addEventListener('click', () => dataModal.open(elements.dataButton));

      elements.main.addEventListener('click', (event) => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        if (button.dataset.action === 'retry') loadData();
        else if (button.dataset.action === 'reset-storage') resetSavedData();
      });
    }

    // ---------------------------------------------------------------- start

    store.subscribe(render);
    wireTabs();
    wireBoard();
    wireList();
    wireArchive();
    wireGlobal();
    setView(viewFromHash(), { updateUrl: false });
    loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
