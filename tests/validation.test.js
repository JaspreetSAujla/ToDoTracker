import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTracker } from './helpers/load-tracker.js';

const TT = loadTracker();

test('statuses and limits match the spec', () => {
  assert.deepEqual([...TT.STATUSES], ['To Do', 'In Progress', 'In Review', 'Done']);
  assert.equal(TT.DEFAULT_STATUS, 'To Do');
  assert.equal(TT.DONE_STATUS, 'Done');
  assert.deepEqual({ ...TT.LIMITS }, { title: 200, description: 5000, notes: 10000 });
  assert.equal(TT.statusSlug('To Do'), 'todo');
  assert.equal(TT.statusSlug('In Progress'), 'progress');
  assert.equal(TT.statusSlug('In Review'), 'review');
  assert.equal(TT.statusSlug('Done'), 'done');
  assert.equal(TT.statusSlug('Unknown'), 'todo');
});

test('validateDraft trims values and reports field errors', () => {
  assert.deepEqual(
    TT.validateDraft({
      title: '  Task ',
      description: ' Details ',
      notes: '  Note  ',
      status: 'To Do',
    }),
    {
      valid: true,
      errors: {},
      values: { title: 'Task', description: 'Details', notes: 'Note', status: 'To Do' },
    },
  );

  const withoutNotes = TT.validateDraft({ title: 'x', description: 'y', status: 'To Do' });
  assert.equal(withoutNotes.valid, true);
  assert.equal(withoutNotes.values.notes, '');

  const blank = TT.validateDraft({
    title: '  ',
    description: '',
    notes: '  ',
    status: 'To Do',
  });
  assert.equal(blank.valid, false);
  assert.equal(blank.errors.title, 'Title is required.');
  assert.equal(blank.errors.description, 'Description is required.');
  assert.equal(blank.errors.notes, undefined);

  const badStatus = TT.validateDraft({ title: 'x', description: 'y', status: 'Nope' });
  assert.match(badStatus.errors.status, /Status must be one of/);

  const ignoredStatus = TT.validateDraft(
    { title: 'x', description: 'y', status: 'Nope' },
    { includeStatus: false },
  );
  assert.equal(ignoredStatus.valid, true);
  assert.equal(ignoredStatus.errors.status, undefined);

  const tooLong = TT.validateDraft({ title: 'x'.repeat(201), description: 'y', status: 'To Do' });
  assert.match(tooLong.errors.title, /200 characters/);

  const longDescription = TT.validateDraft({
    title: 'x',
    description: 'y'.repeat(5001),
    status: 'To Do',
  });
  assert.match(longDescription.errors.description, /5000 characters/);

  const longNotes = TT.validateDraft({
    title: 'x',
    description: 'y',
    notes: 'z'.repeat(10001),
    status: 'To Do',
  });
  assert.match(longNotes.errors.notes, /10000 characters/);
});

test('escapeHtml escapes markup characters', () => {
  assert.equal(
    TT.escapeHtml(`<a href="x">&'`),
    '&lt;a href=&quot;x&quot;&gt;&amp;&#39;',
  );
  assert.equal(TT.escapeHtml(null), '');
  assert.equal(TT.escapeHtml('plain text'), 'plain text');
});

test('grouping keeps original array indexes and counts every status', () => {
  const todos = [
    { title: 'A', status: 'To Do', description: 'a', notes: '' },
    { title: 'B', status: 'Done', description: 'b', notes: '' },
    { title: 'C', status: 'To Do', description: 'c', notes: '' },
    { title: 'D', status: 'Mystery', description: 'd', notes: '' },
  ];
  const groups = TT.groupByStatus(todos);
  assert.deepEqual(
    groups['To Do'].map((entry) => entry.index),
    [0, 2],
  );
  assert.deepEqual(groups.Done, [{ todo: todos[1], index: 1 }]);
  assert.deepEqual(groups['In Progress'], []);
  assert.deepEqual(groups['In Review'], []);
  assert.deepEqual(TT.countByStatus(todos), {
    'To Do': 2,
    'In Progress': 0,
    'In Review': 0,
    Done: 1,
  });
});

test('pluralize handles singular and plural labels', () => {
  assert.equal(TT.pluralize(0, 'ToDo'), '0 ToDos');
  assert.equal(TT.pluralize(1, 'ToDo'), '1 ToDo');
  assert.equal(TT.pluralize(3, 'archived ToDo'), '3 archived ToDos');
});
