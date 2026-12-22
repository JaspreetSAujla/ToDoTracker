(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  const STATUSES = Object.freeze(['To Do', 'In Progress', 'In Review', 'Done']);
  const DEFAULT_STATUS = 'To Do';
  const DONE_STATUS = 'Done';
  const LIMITS = Object.freeze({
    title: 200,
    description: 5000,
    notes: 10000,
  });
  const STATUS_SLUGS = Object.freeze({
    'To Do': 'todo',
    'In Progress': 'progress',
    'In Review': 'review',
    Done: 'done',
  });

  function statusSlug(status) {
    return STATUS_SLUGS[status] ?? 'todo';
  }

  Object.assign(TT, {
    STATUSES,
    DEFAULT_STATUS,
    DONE_STATUS,
    LIMITS,
    STATUS_SLUGS,
    statusSlug,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
