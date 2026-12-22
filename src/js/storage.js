(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  /** Single localStorage key holding both lists, so every save is atomic. */
  const STORAGE_KEY = 'todoTracker.state.v1';
  const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  const EXPORT_FILE_NAMES = Object.freeze({
    current: 'current_todos.json',
    archived: 'archived_todos.json',
  });

  const CURRENT_FILE_PATTERN = /^current_todos(?:[\s(._-].*)?\.json$/i;
  const ARCHIVED_FILE_PATTERN = /^archived_todos(?:[\s(._-].*)?\.json$/i;

  function codedError(message, code) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function pickTodo(todo) {
    return {
      title: todo.title,
      status: todo.status,
      description: todo.description,
      notes: todo.notes,
    };
  }

  /** Keep stored data resilient: always emit objects with the four fields only. */
  function normalizeStoredTodo(entry, { forceStatus } = {}) {
    const { STATUSES, DEFAULT_STATUS } = TT;
    const source = entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : {};
    let status = STATUSES.includes(source.status) ? source.status : DEFAULT_STATUS;
    if (forceStatus) status = forceStatus;
    return {
      title: typeof source.title === 'string' ? source.title : String(source.title ?? ''),
      status,
      description:
        typeof source.description === 'string' ? source.description : String(source.description ?? ''),
      notes: typeof source.notes === 'string' ? source.notes : String(source.notes ?? ''),
    };
  }

  function normalizeStoredList(list, options) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
      .map((entry) => normalizeStoredTodo(entry, options));
  }

  /** Build the exact four-field snapshot persisted in browser storage. */
  function snapshotForStorage(state) {
    return {
      todos: (state?.todos ?? []).map((todo) => pickTodo(normalizeStoredTodo(todo))),
      archived: (state?.archived ?? []).map((todo) =>
        pickTodo(normalizeStoredTodo(todo, { forceStatus: TT.DONE_STATUS })),
      ),
    };
  }

  /** Serialize ToDos exactly as they are stored in the export files. */
  function serializeTodos(todos) {
    const clean = Array.isArray(todos)
      ? todos.map((todo) => pickTodo(normalizeStoredTodo(todo)))
      : [];
    return `${JSON.stringify(clean, null, 2)}\n`;
  }

  /**
   * Validate and normalize the contents of an imported current_todos.json or
   * archived_todos.json file. Throws a user-facing Error when invalid.
   */
  function parseTodosJson(text, { archived = false, sourceName = 'The file' } = {}) {
    const { STATUSES, DONE_STATUS, LIMITS } = TT;

    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`${sourceName} does not contain valid JSON.`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`${sourceName} must contain a JSON array of ToDos.`);
    }

    return parsed.map((entry, index) => {
      const item = `item ${index + 1}`;
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(
          `${sourceName}: ${item} must be an object with title, status, description, and notes.`,
        );
      }

      const title = typeof entry.title === 'string' ? entry.title.trim() : '';
      if (!title) {
        throw new Error(`${sourceName}: ${item} needs a non-empty title.`);
      }
      if (title.length > LIMITS.title) {
        throw new Error(`${sourceName}: ${item} title must be ${LIMITS.title} characters or fewer.`);
      }

      const description = typeof entry.description === 'string' ? entry.description.trim() : '';
      if (!description) {
        throw new Error(`${sourceName}: ${item} needs a non-empty description.`);
      }
      if (description.length > LIMITS.description) {
        throw new Error(
          `${sourceName}: ${item} description must be ${LIMITS.description} characters or fewer.`,
        );
      }

      if (typeof entry.notes !== 'string') {
        throw new Error(
          `${sourceName}: ${item} must include a notes string (use an empty string for no notes).`,
        );
      }
      const notes = entry.notes.trim();
      if (notes.length > LIMITS.notes) {
        throw new Error(
          `${sourceName}: ${item} notes must be ${LIMITS.notes} characters or fewer.`,
        );
      }

      let status;
      if (archived) {
        // Everything in the archive is treated as Done.
        status = DONE_STATUS;
      } else {
        if (!STATUSES.includes(entry.status)) {
          throw new Error(
            `${sourceName}: ${item} has an invalid status. Use: ${STATUSES.join(', ')}.`,
          );
        }
        status = entry.status;
      }

      return { title, status, description, notes };
    });
  }

  /** Which list a selected import file should replace, based on its file name. */
  function importTargetForFile(fileName) {
    const name = String(fileName ?? '').trim();
    if (CURRENT_FILE_PATTERN.test(name)) return 'current';
    if (ARCHIVED_FILE_PATTERN.test(name)) return 'archived';
    return null;
  }

  /** Browser localStorage adapter for the TodoStore. */
  function createLocalStorageAdapter(storage) {
    if (
      !storage ||
      typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function' ||
      typeof storage.removeItem !== 'function'
    ) {
      throw codedError(
        'Browser storage is unavailable. Open this page in a regular browser window with local storage enabled.',
        'STORAGE_UNAVAILABLE',
      );
    }

    return {
      persistent: true,

      load() {
        let raw;
        try {
          raw = storage.getItem(STORAGE_KEY);
        } catch {
          throw codedError('Saved ToDos could not be read from browser storage.', 'STORAGE_READ_FAILED');
        }
        if (raw === null || raw === undefined || raw === '') {
          return { todos: [], archived: [] };
        }

        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch {
          throw codedError(
            'Saved ToDos in this browser are corrupted. Reset saved data to start fresh.',
            'STORAGE_CORRUPT',
          );
        }
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          !Array.isArray(parsed.todos) ||
          !Array.isArray(parsed.archived)
        ) {
          throw codedError(
            'Saved ToDos in this browser have an unexpected format. Reset saved data to start fresh.',
            'STORAGE_CORRUPT',
          );
        }

        return {
          todos: normalizeStoredList(parsed.todos),
          archived: normalizeStoredList(parsed.archived, { forceStatus: TT.DONE_STATUS }),
        };
      },

      save(state) {
        const snapshot = snapshotForStorage(state);
        try {
          storage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
        } catch {
          throw codedError(
            'Could not save to browser storage. It may be full or blocked by browser settings.',
            'STORAGE_WRITE_FAILED',
          );
        }
      },

      clear() {
        try {
          storage.removeItem(STORAGE_KEY);
        } catch {
          throw codedError('Could not clear saved browser data.', 'STORAGE_CLEAR_FAILED');
        }
      },
    };
  }

  /**
   * In-memory fallback used when localStorage is unavailable (for example when
   * a browser blocks storage for local files). Changes last until the page closes.
   */
  function createMemoryAdapter() {
    let saved = { todos: [], archived: [] };
    const clone = (list) => list.map((todo) => ({ ...todo }));

    return {
      persistent: false,

      load() {
        return { todos: clone(saved.todos), archived: clone(saved.archived) };
      },

      save(state) {
        const snapshot = snapshotForStorage(state);
        saved = { todos: snapshot.todos, archived: snapshot.archived };
      },

      clear() {
        saved = { todos: [], archived: [] };
      },
    };
  }

  Object.assign(TT, {
    STORAGE_KEY,
    MAX_IMPORT_BYTES,
    EXPORT_FILE_NAMES,
    normalizeStoredList,
    serializeTodos,
    parseTodosJson,
    importTargetForFile,
    createLocalStorageAdapter,
    createMemoryAdapter,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
