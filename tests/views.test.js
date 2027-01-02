import test from 'node:test';
import assert from 'node:assert/strict';
import { CORE_SCRIPTS, loadTracker } from './helpers/load-tracker.js';

const TT = loadTracker([
  ...CORE_SCRIPTS,
  'js/icons.js',
  'js/views/board.js',
  'js/views/list.js',
  'js/views/archive.js',
]);

const TODOS = [
  { title: 'A', status: 'To Do', description: 'a', notes: '' },
  { title: 'B', status: 'Done', description: 'b', notes: '' },
  { title: 'C', status: 'To Do', description: 'c', notes: '' },
  { title: 'D', status: 'Done', description: 'd', notes: '' },
];

test('board renders draggable cards preserving column order and array indexes', () => {
  const container = { innerHTML: '' };
  TT.renderBoard(container, TODOS);
  const html = container.innerHTML;

  assert.match(html, /<article\s+class="card status-todo"\s+draggable="true"\s+data-index="0"/);
  assert.match(html, /<article\s+class="card status-todo"\s+draggable="true"\s+data-index="2"/);
  assert.match(html, /<article\s+class="card status-done"\s+draggable="true"\s+data-index="1"/);
  assert.match(html, /<article\s+class="card status-done"\s+draggable="true"\s+data-index="3"/);

  const todoColumn = html.slice(
    html.indexOf('data-status="To Do"'),
    html.indexOf('data-status="In Progress"'),
  );
  assert.ok(todoColumn.indexOf('Open ToDo: A') < todoColumn.indexOf('Open ToDo: C'));
});

test('list renders draggable rows preserving section order and array indexes', () => {
  const container = { innerHTML: '' };
  TT.renderList(container, TODOS);
  const html = container.innerHTML;

  assert.match(html, /class="list-row-item" draggable="true" data-index="0"/);
  assert.match(html, /class="list-row-item" draggable="true" data-index="2"/);
  assert.match(html, /class="list-row-item" draggable="true" data-index="1"/);
  assert.match(html, /class="list-row-item" draggable="true" data-index="3"/);

  const todoSection = html.slice(
    html.indexOf('data-status="To Do"'),
    html.indexOf('data-status="In Progress"'),
  );
  assert.ok(todoSection.indexOf('Open ToDo: A') < todoSection.indexOf('Open ToDo: C'));
});

test('archive renders items in the order supplied by the store', () => {
  const container = { innerHTML: '' };
  TT.renderArchive(container, [
    { title: 'Earlier', status: 'Done', description: '1', notes: '' },
    { title: 'Later', status: 'Done', description: '2', notes: '' },
  ]);
  const html = container.innerHTML;
  assert.ok(html.indexOf('Earlier') < html.indexOf('Later'));
});
