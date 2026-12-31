import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTracker } from './helpers/load-tracker.js';

const TT = loadTracker();

function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('serializeTodos writes exactly four fields as pretty JSON', () => {
  const text = TT.serializeTodos([
    { title: 'A', status: 'Done', description: 'Details', notes: 'Note A', id: 7, extra: true },
    { title: 'B', status: 'Unknown', description: 'Other' },
  ]);
  assert.equal(text.endsWith('\n'), true);
  const parsed = JSON.parse(text);
  assert.deepEqual(parsed, [
    { title: 'A', status: 'Done', description: 'Details', notes: 'Note A' },
    { title: 'B', status: 'To Do', description: 'Other', notes: '' },
  ]);
  for (const todo of parsed) {
    assert.deepEqual(Object.keys(todo), ['title', 'status', 'description', 'notes']);
  }
  assert.deepEqual(JSON.parse(TT.serializeTodos(null)), []);
});

test('parseTodosJson accepts current ToDos and normalizes to four fields', () => {
  const parsed = TT.parseTodosJson(
    JSON.stringify([
      {
        title: '  First  ',
        status: 'In Review',
        description: '  Details  ',
        notes: '  Note one  ',
        id: 1,
      },
      { title: 'Second', status: 'Done', description: 'More', notes: '' },
    ]),
    { sourceName: 'current_todos.json' },
  );
  assert.deepEqual(parsed, [
    { title: 'First', status: 'In Review', description: 'Details', notes: 'Note one' },
    { title: 'Second', status: 'Done', description: 'More', notes: '' },
  ]);
  for (const todo of parsed) {
    assert.deepEqual(Object.keys(todo), ['title', 'status', 'description', 'notes']);
  }
  assert.deepEqual(TT.parseTodosJson('[]'), []);
});

test('parseTodosJson forces archived items to Done', () => {
  const parsed = TT.parseTodosJson(
    JSON.stringify([
      {
        title: 'Archived',
        status: 'To Do',
        description: 'Was finished',
        notes: 'Archived note',
      },
      { title: 'No status', description: 'Missing status field', notes: '' },
    ]),
    { archived: true, sourceName: 'archived_todos.json' },
  );
  assert.deepEqual(parsed, [
    { title: 'Archived', status: 'Done', description: 'Was finished', notes: 'Archived note' },
    { title: 'No status', status: 'Done', description: 'Missing status field', notes: '' },
  ]);
});

test('parseTodosJson rejects malformed files with helpful messages', () => {
  const name = 'current_todos.json';
  assert.throws(
    () => TT.parseTodosJson('{ not json', { sourceName: name }),
    /current_todos\.json does not contain valid JSON\./,
  );
  assert.throws(
    () => TT.parseTodosJson('{}', { sourceName: name }),
    /must contain a JSON array/,
  );
  assert.throws(
    () => TT.parseTodosJson('[null]', { sourceName: name }),
    /current_todos\.json: item 1 must be an object/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(JSON.stringify([{ title: 'A', description: 'B', notes: '' }]), {
        sourceName: name,
      }),
    /item 1 has an invalid status/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([
          { title: 'A', status: 'To Do', description: 'B', notes: '' },
          { title: '  ', status: 'To Do', description: 'B', notes: '' },
        ]),
        { sourceName: name },
      ),
    /item 2 needs a non-empty title/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([{ title: 'A', status: 'To Do', description: '', notes: '' }]),
        { sourceName: name },
      ),
    /item 1 needs a non-empty description/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([{ title: 'A', status: 'To Do', description: 'B' }]),
        { sourceName: name },
      ),
    /item 1 must include a notes string/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([{ title: 'A', status: 'To Do', description: 'B', notes: 42 }]),
        { sourceName: name },
      ),
    /item 1 must include a notes string/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([{ title: 'x'.repeat(201), status: 'To Do', description: 'B', notes: '' }]),
        { sourceName: name },
      ),
    /title must be 200 characters or fewer/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([
          { title: 'A', status: 'To Do', description: 'y'.repeat(5001), notes: '' },
        ]),
        { sourceName: name },
      ),
    /description must be 5000 characters or fewer/,
  );
  assert.throws(
    () =>
      TT.parseTodosJson(
        JSON.stringify([
          { title: 'A', status: 'To Do', description: 'B', notes: 'n'.repeat(10001) },
        ]),
        { sourceName: name },
      ),
    /notes must be 10000 characters or fewer/,
  );
});

test('serializeTodosCsv writes the four-column header and RFC 4180 escaping', () => {
  const text = TT.serializeTodosCsv([
    {
      title: 'A',
      status: 'Done',
      description: 'Details, with comma',
      notes: 'Note "A"\nsecond line',
      id: 7,
      extra: true,
    },
    { title: 'B', status: 'Unknown', description: 'Other' },
  ]);
  assert.equal(text.endsWith('\n'), true);
  assert.equal(
    text,
    'title,status,description,notes\n' +
      'A,Done,"Details, with comma","Note ""A""\nsecond line"\n' +
      'B,To Do,Other,\n',
  );
  assert.equal(TT.serializeTodosCsv(null), 'title,status,description,notes\n');
  assert.equal(TT.serializeTodosCsv([]), 'title,status,description,notes\n');
});

test('parseTodosCsv accepts headers in any order and normalizes fields', () => {
  const csv =
    '\uFEFFnotes,title,status,description\r\n' +
    '"  Note one  ","  First  ",In Review,"  Details, extra  "\r\n' +
    ',"Second",Done,"Line 1\nLine 2"\r\n';
  const parsed = TT.parseTodosCsv(csv, { sourceName: 'current_todos.csv' });
  assert.deepEqual(parsed, [
    { title: 'First', status: 'In Review', description: 'Details, extra', notes: 'Note one' },
    { title: 'Second', status: 'Done', description: 'Line 1\nLine 2', notes: '' },
  ]);
  for (const todo of parsed) {
    assert.deepEqual(Object.keys(todo), ['title', 'status', 'description', 'notes']);
  }
  assert.deepEqual(TT.parseTodosCsv('title,status,description,notes\n'), []);
  assert.deepEqual(TT.parseTodosCsv('title,status,description,notes'), []);
});

test('parseTodosCsv forces archived items to Done', () => {
  const parsed = TT.parseTodosCsv(
    'title,status,description,notes\n' +
      'Archived,To Do,Was finished,Archived note\n' +
      'No status,,Missing status field,\n',
    { archived: true, sourceName: 'archived_todos.csv' },
  );
  assert.deepEqual(parsed, [
    { title: 'Archived', status: 'Done', description: 'Was finished', notes: 'Archived note' },
    { title: 'No status', status: 'Done', description: 'Missing status field', notes: '' },
  ]);
});

test('parseTodosCsv rejects malformed files with helpful messages', () => {
  const name = 'current_todos.csv';
  const header = 'title,status,description,notes\n';
  assert.throws(
    () => TT.parseTodosCsv('', { sourceName: name }),
    /current_todos\.csv must start with the header row: title,status,description,notes\./,
  );
  assert.throws(
    () => TT.parseTodosCsv('title,status\n', { sourceName: name }),
    /must start with the header row/,
  );
  assert.throws(
    () => TT.parseTodosCsv('title,status,description,notes,extra\n', { sourceName: name }),
    /must start with the header row/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}A,To Do,B\n`, { sourceName: name }),
    /current_todos\.csv: item 1 must have 4 columns\./,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}A,Nope,B,\n`, { sourceName: name }),
    /item 1 has an invalid status/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header},To Do,B,\n`, { sourceName: name }),
    /item 1 needs a non-empty title/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}A,To Do,,\n`, { sourceName: name }),
    /item 1 needs a non-empty description/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}${'x'.repeat(201)},To Do,B,\n`, { sourceName: name }),
    /title must be 200 characters or fewer/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}A,To Do,${'y'.repeat(5001)},\n`, { sourceName: name }),
    /description must be 5000 characters or fewer/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}A,To Do,B,${'n'.repeat(10001)}\n`, { sourceName: name }),
    /notes must be 10000 characters or fewer/,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}"A"x,To Do,B,\n`, { sourceName: name }),
    /current_todos\.csv does not contain valid CSV\./,
  );
  assert.throws(
    () => TT.parseTodosCsv(`${header}"Unclosed,To Do,B,\n`, { sourceName: name }),
    /current_todos\.csv does not contain valid CSV\./,
  );
});

test('parseTodos dispatches JSON and CSV formats', () => {
  const json = JSON.stringify([
    { title: 'Json', status: 'To Do', description: 'From JSON', notes: '' },
  ]);
  const csv = 'title,status,description,notes\nCsv,To Do,From CSV,\n';
  assert.deepEqual(TT.parseTodos(json, { format: 'json' }), [
    { title: 'Json', status: 'To Do', description: 'From JSON', notes: '' },
  ]);
  assert.deepEqual(TT.parseTodos(csv, { format: 'csv' }), [
    { title: 'Csv', status: 'To Do', description: 'From CSV', notes: '' },
  ]);
  assert.throws(() => TT.parseTodos(csv, { format: 'xml' }), /Unsupported import format/);
});

test('export file names include the local yyyymmdd date suffix', () => {
  const date = new Date(2026, 11, 31, 23, 59, 59);
  assert.equal(TT.formatExportDate(date), '20261231');
  assert.equal(TT.formatExportDate(new Date(2026, 0, 5, 0, 0, 0)), '20260105');
  assert.equal(TT.formatExportDate(new Date(2026, 8, 9, 12, 0, 0)), '20260909');
  assert.deepEqual(TT.getExportFileNames(date), {
    json: {
      current: 'current_todos_20261231.json',
      archived: 'archived_todos_20261231.json',
    },
    csv: {
      current: 'current_todos_20261231.csv',
      archived: 'archived_todos_20261231.csv',
    },
  });
  assert.equal(TT.exportFileName('current', 'json', date), 'current_todos_20261231.json');
  assert.equal(TT.exportFileName('current', 'csv', date), 'current_todos_20261231.csv');
  assert.equal(TT.exportFileName('archived', 'json', date), 'archived_todos_20261231.json');
  assert.equal(TT.exportFileName('archived', 'csv', date), 'archived_todos_20261231.csv');
});

test('importTargetForFile recognizes current and archived file names', () => {
  assert.equal(TT.importTargetForFile('current_todos.json'), 'current');
  assert.equal(TT.importTargetForFile('archived_todos.json'), 'archived');
  assert.equal(TT.importTargetForFile('current_todos (1).json'), 'current');
  assert.equal(TT.importTargetForFile('archived_todos-2.json'), 'archived');
  assert.equal(TT.importTargetForFile('CURRENT_TODOS.JSON'), 'current');
  assert.equal(TT.importTargetForFile('current_todos_20261231.json'), 'current');
  assert.equal(TT.importTargetForFile('archived_todos_20261231.json'), 'archived');
  assert.equal(TT.importTargetForFile('CURRENT_TODOS_20261231.JSON'), 'current');
  assert.equal(TT.importTargetForFile('current_todos.csv'), 'current');
  assert.equal(TT.importTargetForFile('archived_todos.csv'), 'archived');
  assert.equal(TT.importTargetForFile('current_todos (1).csv'), 'current');
  assert.equal(TT.importTargetForFile('archived_todos-2.csv'), 'archived');
  assert.equal(TT.importTargetForFile('ARCHIVED_TODOS.CSV'), 'archived');
  assert.equal(TT.importTargetForFile('current_todos_20261231.csv'), 'current');
  assert.equal(TT.importTargetForFile('archived_todos_20261231.csv'), 'archived');
  assert.equal(TT.importTargetForFile('current_todos_20261231.json', 'json'), 'current');
  assert.equal(TT.importTargetForFile('current_todos_20261231.csv', 'csv'), 'current');
  assert.equal(TT.importTargetForFile('current_todos_20261231.json', 'csv'), null);
  assert.equal(TT.importTargetForFile('current_todos_20261231.csv', 'json'), null);
  assert.equal(TT.importTargetForFile('current_todos.csv', 'csv'), 'current');
  assert.equal(TT.importTargetForFile('current_todos.csv', 'json'), null);
  assert.equal(TT.importTargetForFile('current_todos.json', 'csv'), null);
  assert.equal(TT.importTargetForFile('notes.json'), null);
  assert.equal(TT.importTargetForFile('my_current_todos.json'), null);
  assert.equal(TT.importTargetForFile('current_todos.txt'), null);
  assert.equal(TT.importTargetForFile('current_todos.csv', 'xml'), null);
  assert.equal(TT.importTargetForFile(''), null);
  assert.equal(TT.importTargetForFile(undefined), null);
});

test('localStorage adapter persists and reloads both lists', () => {
  const storage = createFakeStorage();
  const adapter = TT.createLocalStorageAdapter(storage);
  assert.equal(adapter.persistent, true);
  assert.deepEqual(adapter.load(), { todos: [], archived: [] });

  adapter.save({
    todos: [
      { title: 'Task', status: 'In Progress', description: 'Details', notes: 'Notes', id: 1 },
    ],
    archived: [{ title: 'Old', status: 'To Do', description: 'Finished', notes: 'Old notes' }],
  });

  const stored = JSON.parse(storage.map.get(TT.STORAGE_KEY));
  assert.deepEqual(stored, {
    todos: [{ title: 'Task', status: 'In Progress', description: 'Details', notes: 'Notes' }],
    archived: [{ title: 'Old', status: 'Done', description: 'Finished', notes: 'Old notes' }],
  });
  for (const list of [stored.todos, stored.archived]) {
    for (const todo of list) {
      assert.deepEqual(Object.keys(todo), ['title', 'status', 'description', 'notes']);
    }
  }

  assert.deepEqual(adapter.load(), stored);

  adapter.clear();
  assert.equal(storage.map.has(TT.STORAGE_KEY), false);
  assert.deepEqual(adapter.load(), { todos: [], archived: [] });
});

test('localStorage adapter normalizes unexpected stored values on read', () => {
  const storage = createFakeStorage({
    [TT.STORAGE_KEY]: JSON.stringify({
      todos: [
        { title: 'Legacy', status: 'Unknown', description: 'Old', notes: 'Old notes', id: 9 },
        'not an object',
      ],
      archived: [{ title: 'Done', status: 'To Do', description: 'Archived' }],
    }),
  });
  const adapter = TT.createLocalStorageAdapter(storage);
  assert.deepEqual(adapter.load(), {
    todos: [{ title: 'Legacy', status: 'To Do', description: 'Old', notes: 'Old notes' }],
    archived: [{ title: 'Done', status: 'Done', description: 'Archived', notes: '' }],
  });
});

test('localStorage adapter reports corrupt and blocked storage', () => {
  for (const raw of ['{ not json', '{"todos": [], "archived": null}', '[]', 'null']) {
    const storage = createFakeStorage({ [TT.STORAGE_KEY]: raw });
    const adapter = TT.createLocalStorageAdapter(storage);
    assert.throws(
      () => adapter.load(),
      (error) => error.code === 'STORAGE_CORRUPT' && /Reset saved data/.test(error.message),
    );
  }

  const unreadable = createFakeStorage();
  unreadable.getItem = () => {
    throw new Error('blocked');
  };
  assert.throws(
    () => TT.createLocalStorageAdapter(unreadable).load(),
    (error) => error.code === 'STORAGE_READ_FAILED',
  );

  const full = createFakeStorage();
  full.setItem = () => {
    throw new Error('quota');
  };
  assert.throws(
    () => TT.createLocalStorageAdapter(full).save({ todos: [], archived: [] }),
    (error) => error.code === 'STORAGE_WRITE_FAILED',
  );

  const stuck = createFakeStorage();
  stuck.removeItem = () => {
    throw new Error('blocked');
  };
  assert.throws(
    () => TT.createLocalStorageAdapter(stuck).clear(),
    (error) => error.code === 'STORAGE_CLEAR_FAILED',
  );

  assert.throws(
    () => TT.createLocalStorageAdapter(null),
    (error) => error.code === 'STORAGE_UNAVAILABLE',
  );
});

test('memory adapter keeps data for the session and isolates snapshots', () => {
  const adapter = TT.createMemoryAdapter();
  assert.equal(adapter.persistent, false);
  assert.deepEqual(adapter.load(), { todos: [], archived: [] });

  adapter.save({
    todos: [{ title: 'Task', status: 'Done', description: 'Details', notes: 'Notes' }],
    archived: [{ title: 'Old', status: 'To Do', description: 'Finished' }],
  });

  const loaded = adapter.load();
  assert.deepEqual(loaded, {
    todos: [{ title: 'Task', status: 'Done', description: 'Details', notes: 'Notes' }],
    archived: [{ title: 'Old', status: 'Done', description: 'Finished', notes: '' }],
  });

  loaded.todos[0].title = 'Mutated';
  assert.equal(adapter.load().todos[0].title, 'Task');

  adapter.clear();
  assert.deepEqual(adapter.load(), { todos: [], archived: [] });
});
