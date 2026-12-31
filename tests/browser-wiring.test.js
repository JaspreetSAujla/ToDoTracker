import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadTracker, srcDir } from './helpers/load-tracker.js';

test('index.html loads the app with classic scripts so it works from file://', () => {
  const html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script\s+src="([^"]+)"\s*><\/script>/g)].map(
    (match) => match[1],
  );

  assert.equal(html.includes('type="module"'), false, 'module scripts are blocked on file://');
  assert.deepEqual(scripts, [
    'js/constants.js',
    'js/validation.js',
    'js/storage.js',
    'js/store.js',
    'js/icons.js',
    'js/toast.js',
    'js/focus-trap.js',
    'js/views/board.js',
    'js/views/list.js',
    'js/views/archive.js',
    'js/views/states.js',
    'js/modal.js',
    'js/data-modal.js',
    'js/app.js',
  ]);

  for (const script of scripts) {
    assert.equal(fs.existsSync(path.join(srcDir, script)), true, `missing ${script}`);
  }
  assert.match(html, /id="data-btn"/);
  assert.match(html, /id="data-modal-root"/);

  // Load every script in the same order as the browser (app.js only needs a
  // minimal document stub because its DOM wiring waits for DOMContentLoaded).
  const previousDocument = globalThis.document;
  globalThis.document = { readyState: 'loading', addEventListener() {} };
  try {
    const TT = loadTracker(scripts);
    for (const name of [
      'STATUSES',
      'validateDraft',
      'formatExportDate',
      'exportFileName',
      'getExportFileNames',
      'serializeTodosCsv',
      'parseTodosJson',
      'parseTodosCsv',
      'parseTodos',
      'importTargetForFile',
      'TodoStore',
      'icons',
      'createToaster',
      'FocusTrap',
      'renderBoard',
      'renderList',
      'renderArchive',
      'renderLoadError',
      'TodoModal',
      'DataModal',
    ]) {
      assert.notEqual(TT[name], undefined, `TodoTracker.${name} was not registered`);
    }
  } finally {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  }
});

test('the app ships no server or module-only files', () => {
  for (const removed of ['server.js', 'lib/todo-store.js', 'js/api.js']) {
    assert.equal(fs.existsSync(path.join(srcDir, removed)), false, `${removed} should be removed`);
  }
});
