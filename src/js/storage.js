(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  /** Single localStorage key holding both lists, so every save is atomic. */
  const STORAGE_KEY = 'todoTracker.state.v1';
  const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
  const CSV_FIELDS = Object.freeze(['title', 'status', 'description', 'notes']);
  const EXPORT_FILE_BASES = Object.freeze({
    current: 'current_todos',
    archived: 'archived_todos',
  });

  /** Format a local calendar date as yyyymmdd for export file names. */
  function formatExportDate(date = new Date()) {
    const value = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(value.getTime())) throw new Error('Invalid export date.');
    const year = String(value.getFullYear()).padStart(4, '0');
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  }

  function exportFileName(target, format = 'json', date = new Date()) {
    const base = EXPORT_FILE_BASES[target] ?? EXPORT_FILE_BASES.current;
    const normalized = String(format ?? 'json').toLowerCase() === 'csv' ? 'csv' : 'json';
    return `${base}_${formatExportDate(date)}.${normalized}`;
  }

  /** Build the date-stamped export names for both lists in JSON and CSV. */
  function getExportFileNames(date = new Date()) {
    const stamp = formatExportDate(date);
    return {
      json: {
        current: `${EXPORT_FILE_BASES.current}_${stamp}.json`,
        archived: `${EXPORT_FILE_BASES.archived}_${stamp}.json`,
      },
      csv: {
        current: `${EXPORT_FILE_BASES.current}_${stamp}.csv`,
        archived: `${EXPORT_FILE_BASES.archived}_${stamp}.csv`,
      },
    };
  }

  const IMPORT_FILE_PATTERNS = Object.freeze({
    json: Object.freeze({
      current: /^current_todos(?:[\s(._-].*)?\.json$/i,
      archived: /^archived_todos(?:[\s(._-].*)?\.json$/i,
    }),
    csv: Object.freeze({
      current: /^current_todos(?:[\s(._-].*)?\.csv$/i,
      archived: /^archived_todos(?:[\s(._-].*)?\.csv$/i,
    }),
  });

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

  /** Serialize ToDos exactly as they are stored in the JSON export files. */
  function serializeTodos(todos) {
    const clean = Array.isArray(todos)
      ? todos.map((todo) => pickTodo(normalizeStoredTodo(todo)))
      : [];
    return `${JSON.stringify(clean, null, 2)}\n`;
  }

  function escapeCsvField(value) {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  /** Serialize ToDos as RFC 4180 CSV with the four-field header row. */
  function serializeTodosCsv(todos) {
    const clean = Array.isArray(todos)
      ? todos.map((todo) => pickTodo(normalizeStoredTodo(todo)))
      : [];
    const rows = [CSV_FIELDS.join(',')];
    for (const todo of clean) {
      rows.push(CSV_FIELDS.map((field) => escapeCsvField(todo[field])).join(','));
    }
    return `${rows.join('\n')}\n`;
  }

  /** Parse CSV text into rows of string fields, honoring quotes and newlines. */
  function parseCsvRows(text, sourceName) {
    const input = String(text ?? '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    let quoteClosed = false;
    let fieldStarted = false;
    let index = 0;
    const invalid = () => new Error(`${sourceName} does not contain valid CSV.`);

    const finishField = () => {
      row.push(field);
      field = '';
      fieldStarted = false;
      quoteClosed = false;
    };

    const finishRow = () => {
      finishField();
      rows.push(row);
      row = [];
    };

    while (index < input.length) {
      const char = input[index];

      if (inQuotes) {
        if (char === '"') {
          if (input[index + 1] === '"') {
            field += '"';
            index += 2;
            continue;
          }
          inQuotes = false;
          quoteClosed = true;
          index += 1;
          continue;
        }
        field += char;
        index += 1;
        continue;
      }

      if (quoteClosed) {
        if (char === ',') {
          finishField();
          index += 1;
          continue;
        }
        if (char === '\r' || char === '\n') {
          if (char === '\r' && input[index + 1] === '\n') index += 2;
          else index += 1;
          finishRow();
          continue;
        }
        throw invalid();
      }

      if (char === '"') {
        if (fieldStarted || field !== '') throw invalid();
        inQuotes = true;
        fieldStarted = true;
        index += 1;
        continue;
      }
      if (char === ',') {
        finishField();
        index += 1;
        continue;
      }
      if (char === '\r' || char === '\n') {
        if (char === '\r' && input[index + 1] === '\n') index += 2;
        else index += 1;
        finishRow();
        continue;
      }

      field += char;
      fieldStarted = true;
      index += 1;
    }

    if (inQuotes) throw invalid();
    if (field !== '' || quoteClosed || row.length > 0) finishRow();
    return rows;
  }

  /**
   * Validate and normalize parsed ToDo entries. Shared by JSON and CSV import
   * so both formats enforce the same data model and errors.
   */
  function validateTodoEntries(entries, { archived = false, sourceName = 'The file' } = {}) {
    const { STATUSES, DONE_STATUS, LIMITS } = TT;

    return entries.map((entry, index) => {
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

  /**
   * Validate and normalize the contents of an imported current_todos JSON file
   * (with or without the yyyymmdd date suffix). Throws a user-facing Error when
   * invalid.
   */
  function parseTodosJson(text, options = {}) {
    const { sourceName = 'The file' } = options;
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`${sourceName} does not contain valid JSON.`);
    }

    if (!Array.isArray(parsed)) {
      throw new Error(`${sourceName} must contain a JSON array of ToDos.`);
    }

    return validateTodoEntries(parsed, options);
  }

  /**
   * Validate and normalize an imported current_todos or archived_todos CSV file
   * (with or without the yyyymmdd date suffix). The header row must contain
   * title, status, description, and notes in any order; each remaining row is
   * one ToDo.
   */
  function parseTodosCsv(text, options = {}) {
    const { sourceName = 'The file' } = options;
    const headerHelp = `must start with the header row: ${CSV_FIELDS.join(',')}`;
    const rows = parseCsvRows(text, sourceName);
    if (rows.length === 0) {
      throw new Error(`${sourceName} ${headerHelp}.`);
    }

    const header = rows[0];
    const headerIsValid =
      header.length === CSV_FIELDS.length && CSV_FIELDS.every((field) => header.includes(field));
    if (!headerIsValid) {
      throw new Error(`${sourceName} ${headerHelp}.`);
    }

    const columnFor = Object.fromEntries(
      CSV_FIELDS.map((field) => [field, header.indexOf(field)]),
    );
    const entries = [];
    let itemNumber = 0;
    for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
      const row = rows[rowIndex];
      if (row.length === 1 && row[0] === '') continue;
      itemNumber += 1;
      if (row.length !== header.length) {
        throw new Error(`${sourceName}: item ${itemNumber} must have ${header.length} columns.`);
      }
      entries.push({
        title: row[columnFor.title],
        status: row[columnFor.status],
        description: row[columnFor.description],
        notes: row[columnFor.notes],
      });
    }

    return validateTodoEntries(entries, options);
  }

  /** Parse imported ToDos using the selected file format. */
  function parseTodos(text, { format = 'json', ...options } = {}) {
    const normalized = String(format ?? 'json').toLowerCase();
    if (normalized === 'csv') return parseTodosCsv(text, options);
    if (normalized === 'json') return parseTodosJson(text, options);
    throw new Error(`Unsupported import format: ${format}.`);
  }

  /**
   * Which list a selected import file should replace, based on its file name.
   * When a format is supplied, only files with that extension match.
   */
  function importTargetForFile(fileName, format) {
    const name = String(fileName ?? '').trim();
    if (!name) return null;
    let formats;
    if (format === undefined || format === null) {
      formats = ['json', 'csv'];
    } else if (Object.prototype.hasOwnProperty.call(IMPORT_FILE_PATTERNS, format)) {
      formats = [format];
    } else {
      return null;
    }

    for (const candidate of formats) {
      const patterns = IMPORT_FILE_PATTERNS[candidate];
      if (patterns.current.test(name)) return 'current';
      if (patterns.archived.test(name)) return 'archived';
    }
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
    EXPORT_FILE_BASES,
    formatExportDate,
    exportFileName,
    getExportFileNames,
    CSV_FIELDS,
    normalizeStoredList,
    serializeTodos,
    serializeTodosCsv,
    parseTodosJson,
    parseTodosCsv,
    parseTodos,
    importTargetForFile,
    createLocalStorageAdapter,
    createMemoryAdapter,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
