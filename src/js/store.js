(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  /**
   * Observable application state backed by a storage adapter (localStorage in
   * the browser). Every mutation is persisted before subscribers are notified,
   * so a failed save leaves the current state untouched.
   */
  class TodoStore {
    #adapter;
    #listeners = new Set();

    constructor(adapter) {
      if (!adapter) throw new Error('TodoStore requires a storage adapter.');
      this.#adapter = adapter;
      this.state = Object.freeze({ todos: [], archived: [], loaded: false });
    }

    subscribe(listener) {
      this.#listeners.add(listener);
      return () => this.#listeners.delete(listener);
    }

    load() {
      const snapshot = this.#adapter.load();
      this.#commit({
        todos: snapshot.todos,
        archived: snapshot.archived,
        loaded: true,
      });
    }

    create(input) {
      const { DEFAULT_STATUS } = TT;
      const values = this.#validate({
        title: input?.title,
        description: input?.description,
        notes: input?.notes,
        status: DEFAULT_STATUS,
      });
      const todos = [
        ...this.state.todos,
        {
          title: values.title,
          status: DEFAULT_STATUS,
          description: values.description,
          notes: values.notes,
        },
      ];
      this.#persist({ todos, archived: this.state.archived });
    }

    update(index, patch) {
      const todos = [...this.state.todos];
      const existing = this.#assertIndex(todos, index, 'ToDo not found.');
      const values = this.#validate({
        title: patch?.title === undefined ? existing.title : patch.title,
        description: patch?.description === undefined ? existing.description : patch.description,
        notes: patch?.notes === undefined ? existing.notes : patch.notes,
        status: patch?.status === undefined ? existing.status : patch.status,
      });
      todos[index] = {
        title: values.title,
        status: values.status,
        description: values.description,
        notes: values.notes,
      };
      this.#persist({ todos, archived: this.state.archived });
    }

    remove(index) {
      const todos = [...this.state.todos];
      this.#assertIndex(todos, index, 'ToDo not found.');
      todos.splice(index, 1);
      this.#persist({ todos, archived: this.state.archived });
    }

    /**
     * Move a ToDo to a position in a status column/section, optionally changing
     * its status. `beforeIndex` is the original array index of the ToDo that the
     * moved item should be inserted before, or null to place it at the end of the
     * target status group.
     */
    move(index, targetStatus, beforeIndex = null) {
      const { STATUSES } = TT;
      if (!STATUSES.includes(targetStatus)) {
        throw new Error(`Status must be one of: ${STATUSES.join(', ')}.`);
      }

      const todos = [...this.state.todos];
      const existing = this.#assertIndex(todos, index, 'ToDo not found.');
      if (
        beforeIndex !== null &&
        beforeIndex !== undefined &&
        (!Number.isInteger(beforeIndex) ||
          beforeIndex < 0 ||
          beforeIndex >= todos.length ||
          beforeIndex === index)
      ) {
        throw new Error('Invalid drop position.');
      }

      const [removed] = todos.splice(index, 1);
      const moved = { ...removed, status: targetStatus };
      let insertAt;
      if (beforeIndex === null || beforeIndex === undefined) {
        let lastInStatus = -1;
        for (let i = todos.length - 1; i >= 0; i -= 1) {
          if (todos[i].status === targetStatus) {
            lastInStatus = i;
            break;
          }
        }
        insertAt = lastInStatus === -1 ? todos.length : lastInStatus + 1;
      } else {
        insertAt = beforeIndex > index ? beforeIndex - 1 : beforeIndex;
      }

      if (existing.status === targetStatus && insertAt === index) return;
      todos.splice(insertAt, 0, moved);
      this.#persist({ todos, archived: this.state.archived });
    }

    /** Move a Done item from the board into the archive. */
    archive(index) {
      const { DONE_STATUS } = TT;
      const todos = [...this.state.todos];
      const item = this.#assertIndex(todos, index, 'ToDo not found.');
      if (item.status !== DONE_STATUS) {
        throw new Error('Only ToDos in the Done column can be archived.');
      }
      todos.splice(index, 1);
      const archived = [...this.state.archived, { ...item, status: DONE_STATUS }];
      this.#persist({ todos, archived });
    }

    /** Move an archived item back to the board's Done column. */
    restore(index) {
      const archived = [...this.state.archived];
      const item = this.#assertIndex(archived, index, 'Archived ToDo not found.');
      archived.splice(index, 1);
      const todos = [...this.state.todos, { ...item, status: TT.DONE_STATUS }];
      this.#persist({ todos, archived });
    }

    removeArchived(index) {
      const archived = [...this.state.archived];
      this.#assertIndex(archived, index, 'Archived ToDo not found.');
      archived.splice(index, 1);
      this.#persist({ todos: this.state.todos, archived });
    }

    /**
     * Replace current and/or archived ToDos with parsed JSON or CSV file
     * contents. Each entry is { name, text, format? }, where format defaults to
     * json. Everything is validated before saving so a bad file never leaves a
     * half-applied import. Returns the new list lengths.
     */
    importData({ current, archived } = {}) {
      if (!current && !archived) {
        throw new Error('Choose at least one file to import.');
      }
      const next = { todos: this.state.todos, archived: this.state.archived };
      if (current) {
        next.todos = TT.parseTodos(current.text, {
          format: current.format ?? 'json',
          archived: false,
          sourceName: current.name || 'The current ToDos file',
        });
      }
      if (archived) {
        next.archived = TT.parseTodos(archived.text, {
          format: archived.format ?? 'json',
          archived: true,
          sourceName: archived.name || 'The archived ToDos file',
        });
      }
      this.#persist(next);
      return { todos: next.todos.length, archived: next.archived.length };
    }

    #validate(values) {
      const result = TT.validateDraft(values, { includeStatus: true });
      if (!result.valid) {
        throw new Error(Object.values(result.errors)[0] || 'Invalid ToDo.');
      }
      return result.values;
    }

    #assertIndex(list, index, message) {
      if (!Number.isInteger(index) || index < 0 || index >= list.length) {
        throw new Error(message);
      }
      return list[index];
    }

    #persist(next) {
      this.#adapter.save({ todos: next.todos, archived: next.archived });
      this.#commit({ todos: next.todos, archived: next.archived, loaded: true });
    }

    #commit(nextState) {
      this.state = Object.freeze(nextState);
      for (const listener of this.#listeners) {
        listener(this.state);
      }
    }
  }

  TT.TodoStore = TodoStore;
})(typeof globalThis !== 'undefined' ? globalThis : window);
