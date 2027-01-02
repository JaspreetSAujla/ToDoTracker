import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTracker } from './helpers/load-tracker.js';

const TT = loadTracker();

function makeStore(seed) {
  const adapter = TT.createMemoryAdapter();
  if (seed) adapter.save(seed);
  const store = new TT.TodoStore(adapter);
  store.load();
  return { store, adapter };
}

test('store loads saved data and freezes the state snapshot', () => {
  const { store } = makeStore({
    todos: [{ title: 'A', status: 'To Do', description: 'a', notes: 'Note a' }],
    archived: [{ title: 'Old', status: 'Done', description: 'old', notes: 'Old note' }],
  });
  assert.equal(store.state.loaded, true);
  assert.equal(store.state.todos.length, 1);
  assert.equal(store.state.archived.length, 1);
  assert.equal(Object.isFrozen(store.state), true);
});

test('create trims input and always starts in To Do', () => {
  const { store } = makeStore();
  store.create({
    title: '  Task  ',
    description: '  Details  ',
    notes: '  Note  ',
    status: 'Done',
  });
  store.create({ title: 'Second', description: 'More' });
  assert.deepEqual(store.state.todos, [
    { title: 'Task', status: 'To Do', description: 'Details', notes: 'Note' },
    { title: 'Second', status: 'To Do', description: 'More', notes: '' },
  ]);
  for (const todo of store.state.todos) {
    assert.deepEqual(Object.keys(todo), ['title', 'status', 'description', 'notes']);
  }
});

test('create validates required fields and leaves state untouched on failure', () => {
  const { store } = makeStore();
  assert.throws(() => store.create({ title: '   ', description: 'x' }), /Title is required/);
  assert.throws(() => store.create({ title: 'x' }), /Description is required/);
  assert.throws(
    () => store.create({ title: 'x'.repeat(201), description: 'y' }),
    /200 characters/,
  );
  assert.throws(
    () => store.create({ title: 'x', description: 'y', notes: 'n'.repeat(10001) }),
    /10000 characters/,
  );
  assert.equal(store.state.todos.length, 0);
});

test('update merges partial patches and validates status', () => {
  const { store } = makeStore({
    todos: [
      { title: 'A', status: 'To Do', description: 'a', notes: 'Note a' },
      { title: 'B', status: 'In Progress', description: 'b', notes: 'Note b' },
    ],
  });
  store.update(0, { status: 'In Progress' });
  assert.deepEqual(store.state.todos[0], {
    title: 'A',
    status: 'In Progress',
    description: 'a',
    notes: 'Note a',
  });

  store.update(1, { title: '  B2  ', description: ' b2 ' });
  assert.deepEqual(store.state.todos[1], {
    title: 'B2',
    status: 'In Progress',
    description: 'b2',
    notes: 'Note b',
  });

  store.update(1, { notes: '  Updated notes  ' });
  assert.equal(store.state.todos[1].notes, 'Updated notes');

  assert.throws(() => store.update(0, { status: 'Blocked' }), /Status must be one of/);
  assert.throws(() => store.update(0, { title: '' }), /Title is required/);
  assert.throws(() => store.update(0, { notes: 'n'.repeat(10001) }), /10000 characters/);
  assert.throws(() => store.update(9, { title: 'x' }), /ToDo not found/);
  assert.throws(() => store.remove(-1), /ToDo not found/);
  assert.equal(store.state.todos[0].status, 'In Progress');
});

test('remove deletes by index and reports missing indexes', () => {
  const { store } = makeStore({
    todos: [
      { title: 'A', status: 'To Do', description: 'a', notes: '' },
      { title: 'B', status: 'To Do', description: 'b', notes: '' },
    ],
  });
  store.remove(0);
  assert.deepEqual(store.state.todos, [
    { title: 'B', status: 'To Do', description: 'b', notes: '' },
  ]);
  assert.throws(() => store.remove(0.5), /ToDo not found/);
  assert.throws(() => store.remove(3), /ToDo not found/);
});

test('move reorders ToDos within a status column and persists the order', () => {
  const { store, adapter } = makeStore({
    todos: [
      { title: 'One', status: 'To Do', description: '1', notes: '' },
      { title: 'Two', status: 'To Do', description: '2', notes: '' },
      { title: 'Three', status: 'To Do', description: '3', notes: '' },
    ],
  });

  store.move(2, 'To Do', 1);
  assert.deepEqual(
    store.state.todos.map((todo) => todo.title),
    ['One', 'Three', 'Two'],
  );
  assert.deepEqual(
    adapter.load().todos.map((todo) => todo.title),
    ['One', 'Three', 'Two'],
  );

  store.move(0, 'To Do', null);
  assert.deepEqual(
    store.state.todos.map((todo) => todo.title),
    ['Three', 'Two', 'One'],
  );

  store.move(2, 'To Do', 0);
  assert.deepEqual(
    store.state.todos.map((todo) => todo.title),
    ['One', 'Three', 'Two'],
  );
});

test('move accepts cross-column drops at a specific position and validates input', () => {
  const { store, adapter } = makeStore({
    todos: [
      { title: 'A', status: 'To Do', description: 'a', notes: '' },
      { title: 'B', status: 'In Progress', description: 'b', notes: '' },
      { title: 'C', status: 'In Progress', description: 'c', notes: '' },
      { title: 'D', status: 'Done', description: 'd', notes: '' },
    ],
  });

  store.move(0, 'In Progress', 2);
  assert.deepEqual(
    store.state.todos.map((todo) => `${todo.title}:${todo.status}`),
    ['B:In Progress', 'A:In Progress', 'C:In Progress', 'D:Done'],
  );
  assert.deepEqual(
    adapter.load().todos.map((todo) => `${todo.title}:${todo.status}`),
    ['B:In Progress', 'A:In Progress', 'C:In Progress', 'D:Done'],
  );

  store.move(3, 'To Do', null);
  assert.deepEqual(store.state.todos[3], {
    title: 'D',
    status: 'To Do',
    description: 'd',
    notes: '',
  });

  const before = store.state;
  store.move(0, 'In Progress', 1);
  assert.equal(store.state, before);

  assert.throws(() => store.move(9, 'To Do'), /ToDo not found/);
  assert.throws(() => store.move(0, 'Blocked'), /Status must be one of/);
  assert.throws(() => store.move(0, 'In Progress', 0), /Invalid drop position/);
  assert.throws(() => store.move(0, 'In Progress', -1), /Invalid drop position/);
  assert.throws(() => store.move(0, 'In Progress', 99), /Invalid drop position/);
});

test('archived ToDos stay in the order they were archived', () => {
  const { store, adapter } = makeStore({
    todos: [
      { title: 'First', status: 'Done', description: '1', notes: '' },
      { title: 'Second', status: 'Done', description: '2', notes: '' },
      { title: 'Third', status: 'Done', description: '3', notes: '' },
    ],
  });

  store.archive(2);
  store.archive(0);
  store.archive(0);

  assert.deepEqual(
    store.state.archived.map((todo) => todo.title),
    ['Third', 'First', 'Second'],
  );
  assert.deepEqual(
    adapter.load().archived.map((todo) => todo.title),
    ['Third', 'First', 'Second'],
  );

  store.restore(1);
  store.archive(store.state.todos.length - 1);
  assert.deepEqual(
    store.state.archived.map((todo) => todo.title),
    ['Third', 'Second', 'First'],
  );
});

test('archiving only accepts Done ToDos and moves them out of the board', () => {
  const { store } = makeStore({
    todos: [
      { title: 'Pending', status: 'In Review', description: 'Not done', notes: 'Pending note' },
      { title: 'Finished', status: 'Done', description: 'Done', notes: 'Done note' },
    ],
  });

  assert.throws(() => store.archive(0), /Only ToDos in the Done column/);
  assert.equal(store.state.todos.length, 2);
  assert.equal(store.state.archived.length, 0);

  store.archive(1);
  assert.deepEqual(store.state.todos, [
    { title: 'Pending', status: 'In Review', description: 'Not done', notes: 'Pending note' },
  ]);
  assert.deepEqual(store.state.archived, [
    { title: 'Finished', status: 'Done', description: 'Done', notes: 'Done note' },
  ]);
  assert.throws(() => store.archive(5), /ToDo not found/);
});

test('archived ToDos can be restored to Done or deleted', () => {
  const { store } = makeStore({
    todos: [{ title: 'Task', status: 'Done', description: 'Details', notes: 'Task note' }],
  });
  store.archive(0);
  assert.equal(store.state.todos.length, 0);

  store.restore(0);
  assert.deepEqual(store.state.todos, [
    { title: 'Task', status: 'Done', description: 'Details', notes: 'Task note' },
  ]);
  assert.equal(store.state.archived.length, 0);
  assert.throws(() => store.restore(0), /Archived ToDo not found/);

  store.archive(0);
  store.removeArchived(0);
  assert.equal(store.state.archived.length, 0);
  assert.throws(() => store.removeArchived(0), /Archived ToDo not found/);
});

test('importData replaces one or both lists in a single save', () => {
  const { store, adapter } = makeStore({
    todos: [{ title: 'Old current', status: 'To Do', description: 'old', notes: 'old note' }],
    archived: [{ title: 'Old archived', status: 'Done', description: 'old', notes: 'old note' }],
  });

  let saves = 0;
  const originalSave = adapter.save.bind(adapter);
  adapter.save = (state) => {
    saves += 1;
    originalSave(state);
  };

  const counts = store.importData({
    current: {
      name: 'current_todos.json',
      text: JSON.stringify([
        {
          title: ' New ',
          status: 'In Progress',
          description: ' New details ',
          notes: ' New note ',
        },
      ]),
    },
  });
  assert.deepEqual(counts, { todos: 1, archived: 1 });
  assert.deepEqual(store.state.todos, [
    { title: 'New', status: 'In Progress', description: 'New details', notes: 'New note' },
  ]);
  assert.deepEqual(store.state.archived, [
    { title: 'Old archived', status: 'Done', description: 'old', notes: 'old note' },
  ]);
  assert.equal(saves, 1);

  const both = store.importData({
    current: {
      name: 'current_todos.json',
      text: JSON.stringify([
        { title: 'Fresh', status: 'To Do', description: 'Fresh details', notes: 'Fresh note' },
      ]),
    },
    archived: {
      name: 'archived_todos.json',
      text: JSON.stringify([
        { title: 'Kept', status: 'To Do', description: 'Forced Done', notes: 'Forced note' },
      ]),
    },
  });
  assert.deepEqual(both, { todos: 1, archived: 1 });
  assert.deepEqual(store.state.todos[0].title, 'Fresh');
  assert.deepEqual(store.state.archived[0], {
    title: 'Kept',
    status: 'Done',
    description: 'Forced Done',
    notes: 'Forced note',
  });
  assert.equal(saves, 2);

  assert.throws(() => store.importData({}), /Choose at least one file/);
});

test('importData replaces lists from CSV entries when format is csv', () => {
  const { store, adapter } = makeStore({
    todos: [{ title: 'Old current', status: 'To Do', description: 'old', notes: 'old note' }],
    archived: [{ title: 'Old archived', status: 'Done', description: 'old', notes: 'old note' }],
  });

  let saves = 0;
  const originalSave = adapter.save.bind(adapter);
  adapter.save = (state) => {
    saves += 1;
    originalSave(state);
  };

  const counts = store.importData({
    current: {
      name: 'current_todos.csv',
      format: 'csv',
      text:
        'title,status,description,notes\n' +
        'CSV Task,In Progress,"Details, here","Note ""quoted"""\n',
    },
  });
  assert.deepEqual(counts, { todos: 1, archived: 1 });
  assert.deepEqual(store.state.todos, [
    {
      title: 'CSV Task',
      status: 'In Progress',
      description: 'Details, here',
      notes: 'Note "quoted"',
    },
  ]);
  assert.deepEqual(store.state.archived, [
    { title: 'Old archived', status: 'Done', description: 'old', notes: 'old note' },
  ]);
  assert.equal(saves, 1);

  const both = store.importData({
    current: {
      name: 'current_todos.csv',
      format: 'csv',
      text: 'title,status,description,notes\nFresh,To Do,Fresh details,Fresh note\n',
    },
    archived: {
      name: 'archived_todos.csv',
      format: 'csv',
      text: 'title,status,description,notes\nKept,To Do,Forced Done,Forced note\n',
    },
  });
  assert.deepEqual(both, { todos: 1, archived: 1 });
  assert.deepEqual(store.state.todos[0], {
    title: 'Fresh',
    status: 'To Do',
    description: 'Fresh details',
    notes: 'Fresh note',
  });
  assert.deepEqual(store.state.archived[0], {
    title: 'Kept',
    status: 'Done',
    description: 'Forced Done',
    notes: 'Forced note',
  });
  assert.equal(saves, 2);

  assert.throws(
    () =>
      store.importData({
        current: {
          name: 'current_todos.csv',
          format: 'csv',
          text: 'title,status,description,notes\nFresh,To Do,Fresh details,Fresh note\n',
        },
        archived: {
          name: 'archived_todos.csv',
          format: 'csv',
          text: 'not a CSV header\n',
        },
      }),
    /archived_todos\.csv must start with the header row/,
  );
  assert.equal(saves, 2);
  assert.equal(store.state.todos[0].title, 'Fresh');
});

test('importData validates every file before changing state', () => {
  const { store, adapter } = makeStore({
    todos: [{ title: 'Keep me', status: 'To Do', description: 'Original', notes: 'Original note' }],
    archived: [{ title: 'Archived', status: 'Done', description: 'Keep', notes: 'Keep note' }],
  });
  let saves = 0;
  const originalSave = adapter.save.bind(adapter);
  adapter.save = (state) => {
    saves += 1;
    originalSave(state);
  };
  const before = store.state;

  assert.throws(
    () =>
      store.importData({
        current: {
          name: 'current_todos.json',
          text: JSON.stringify([
            { title: 'Valid', status: 'Done', description: 'Valid', notes: '' },
          ]),
        },
        archived: { name: 'archived_todos.json', text: 'not json' },
      }),
    /archived_todos\.json does not contain valid JSON\./,
  );

  assert.throws(
    () =>
      store.importData({
        current: {
          name: 'current_todos.json',
          text: JSON.stringify([{ title: 'Missing', status: 'To Do', description: 'No notes' }]),
        },
      }),
    /must include a notes string/,
  );

  assert.equal(saves, 0);
  assert.equal(store.state, before);
  assert.equal(store.state.todos[0].title, 'Keep me');
});

test('importData can recover a store whose saved data failed to load', () => {
  const storage = {
    getItem: () => '{ corrupted',
    setItem() {},
    removeItem() {},
  };
  const adapter = TT.createLocalStorageAdapter(storage);
  const store = new TT.TodoStore(adapter);
  assert.throws(() => store.load(), (error) => error.code === 'STORAGE_CORRUPT');
  assert.equal(store.state.loaded, false);

  store.importData({
    current: {
      name: 'current_todos.json',
      text: JSON.stringify([
        { title: 'Recovered', status: 'Done', description: 'From file', notes: 'Recovered note' },
      ]),
    },
  });
  assert.equal(store.state.loaded, true);
  assert.deepEqual(store.state.todos, [
    { title: 'Recovered', status: 'Done', description: 'From file', notes: 'Recovered note' },
  ]);
});

test('mutations are persisted before subscribers are notified', () => {
  const adapter = TT.createMemoryAdapter();
  const store = new TT.TodoStore(adapter);
  const notifications = [];
  const unsubscribe = store.subscribe((state) => {
    // The adapter must already hold the data when the listener runs.
    const saved = adapter.load();
    notifications.push({
      todos: state.todos.length,
      archived: state.archived.length,
      storedTodos: saved.todos.length,
      storedArchived: saved.archived.length,
    });
  });

  store.load();
  store.create({ title: 'A', description: 'a' });
  store.create({ title: 'B', description: 'b' });
  store.update(0, { status: 'Done' });
  store.archive(0);
  store.update(0, { status: 'Done' });
  store.archive(0);
  store.restore(0);
  store.removeArchived(0);
  store.remove(0);

  assert.deepEqual(notifications, [
    { todos: 0, archived: 0, storedTodos: 0, storedArchived: 0 },
    { todos: 1, archived: 0, storedTodos: 1, storedArchived: 0 },
    { todos: 2, archived: 0, storedTodos: 2, storedArchived: 0 },
    { todos: 2, archived: 0, storedTodos: 2, storedArchived: 0 },
    { todos: 1, archived: 1, storedTodos: 1, storedArchived: 1 },
    { todos: 1, archived: 1, storedTodos: 1, storedArchived: 1 },
    { todos: 0, archived: 2, storedTodos: 0, storedArchived: 2 },
    { todos: 1, archived: 1, storedTodos: 1, storedArchived: 1 },
    { todos: 1, archived: 0, storedTodos: 1, storedArchived: 0 },
    { todos: 0, archived: 0, storedTodos: 0, storedArchived: 0 },
  ]);

  unsubscribe();
  store.create({ title: 'C', description: 'c' });
  assert.equal(notifications.length, 10);
});

test('a storage write failure leaves state untouched and propagates the error', () => {
  const backing = TT.createMemoryAdapter();
  const failing = {
    load: () => backing.load(),
    save() {
      throw new Error('Storage is full.');
    },
    clear: () => backing.clear(),
  };
  const store = new TT.TodoStore(failing);
  store.load();
  const before = store.state;

  assert.throws(() => store.create({ title: 'A', description: 'a' }), /Storage is full\./);
  assert.equal(store.state, before);
  assert.equal(store.state.todos.length, 0);
});

test('a second store restores everything saved through localStorage', () => {
  const map = new Map();
  const storage = {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };

  const first = new TT.TodoStore(TT.createLocalStorageAdapter(storage));
  first.load();
  first.create({ title: 'Persisted', description: 'Survives a reload', notes: 'Keep notes' });
  first.update(0, { status: 'Done' });
  first.archive(0);

  const second = new TT.TodoStore(TT.createLocalStorageAdapter(storage));
  second.load();
  assert.deepEqual(second.state.todos, []);
  assert.deepEqual(second.state.archived, [
    { title: 'Persisted', status: 'Done', description: 'Survives a reload', notes: 'Keep notes' },
  ]);
});
