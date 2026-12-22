(function (global) {
  'use strict';

  const TT = (global.TodoTracker = global.TodoTracker || {});

  const HTML_ESCAPES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };

  /** Escape a value for safe interpolation into HTML text or attributes. */
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
  }

  /** Trim and validate a ToDo form draft. Returns field errors when invalid. */
  function validateDraft({ title, description, notes, status }, { includeStatus = true } = {}) {
    const { LIMITS, STATUSES } = TT;
    const errors = {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    const cleanDescription = typeof description === 'string' ? description.trim() : '';
    const cleanNotes = typeof notes === 'string' ? notes.trim() : '';

    if (!cleanTitle) {
      errors.title = 'Title is required.';
    } else if (cleanTitle.length > LIMITS.title) {
      errors.title = `Title must be ${LIMITS.title} characters or fewer.`;
    }

    if (!cleanDescription) {
      errors.description = 'Description is required.';
    } else if (cleanDescription.length > LIMITS.description) {
      errors.description = `Description must be ${LIMITS.description} characters or fewer.`;
    }

    if (cleanNotes.length > LIMITS.notes) {
      errors.notes = `Notes must be ${LIMITS.notes} characters or fewer.`;
    }

    if (includeStatus && !STATUSES.includes(status)) {
      errors.status = `Status must be one of: ${STATUSES.join(', ')}.`;
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      values: {
        title: cleanTitle,
        description: cleanDescription,
        notes: cleanNotes,
        status,
      },
    };
  }

  /** Group ToDos by status while preserving their original array index. */
  function groupByStatus(todos, statuses = TT.STATUSES) {
    const groups = Object.fromEntries(statuses.map((status) => [status, []]));
    todos.forEach((todo, index) => {
      if (groups[todo.status]) {
        groups[todo.status].push({ todo, index });
      }
    });
    return groups;
  }

  /** Count how many ToDos are in each status column. */
  function countByStatus(todos, statuses = TT.STATUSES) {
    const counts = Object.fromEntries(statuses.map((status) => [status, 0]));
    for (const todo of todos) {
      if (counts[todo.status] !== undefined) counts[todo.status] += 1;
    }
    return counts;
  }

  function pluralize(count, singular, plural = `${singular}s`) {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  Object.assign(TT, {
    escapeHtml,
    validateDraft,
    groupByStatus,
    countByStatus,
    pluralize,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
