# ToDoTracker

A dark-mode To Do list tracker with a drag-and-drop board (**Table View**), a grouped **List View**, and an archive. Built with plain HTML, CSS, and JavaScript — no build step, no dependencies, and no server.

## Run

Open `src/index.html` in a browser (double-click it, or drag it into a browser window). That's it.

Your ToDos are saved automatically in this browser on this device. Use **Import / Export** in the top-right corner to:

- **Export** your ToDos as `current_todos.json` and `archived_todos.json` (keep them in `./toDos/` as a backup).
- **Import** either or both files back into the browser — for example on another machine or after clearing browser data. Importing replaces the matching list in the browser after a confirmation step.

Browsers do not let a local HTML file write to disk silently, so the files in `./toDos/` are updated through Export rather than automatically. The exported format matches what Import expects.

## Features

- **Table View** with four status columns: To Do, In Progress, In Review, Done
- **Drag and drop** a card to another column to move it and update its status
- **List View** tab showing the same ToDos grouped under the same four status headings
- **New ToDo** opens a pop-up with required Title and Description and optional Notes; new ToDos start in To Do
- **Click a card or list row** to open it in a pop-up where Title, Description, Notes, and Status are all editable
- **Done ToDos can be archived or deleted** from the pop-up
- **Archived tab** listing archived ToDos, with Restore (back to Done) and Delete actions
- **Import / Export** dialog for backing up and loading `current_todos.json` and `archived_todos.json`
- Dark colour scheme by default, keyboard-accessible tabs, focus-trapped modals, and a responsive layout

## Data

Every ToDo has exactly four fields: `title`, `status`, `description`, and `notes`. `notes` may be an empty string; exported files always include it, and imported files must include all four fields. Field limits are 200 characters for `title`, 5000 for `description`, and 10000 for `notes`.

| File | Contents |
| --- | --- |
| `./toDos/current_todos.json` | Exported active ToDos shown on the board |
| `./toDos/archived_todos.json` | Exported archived ToDos |

Browser storage uses the `todoTracker.state.v1` key in `localStorage` and holds both lists together, so every change is saved atomically. If browser storage is blocked, the app falls back to in-memory storage for that tab and shows a warning. The `toDos/` folder is gitignored.

## Project structure

```text
src/
  index.html           Markup, tabs, header actions, and modal/toast roots
  styles.css           Dark theme, status colours, responsive rules
  favicon.svg
  js/
    constants.js       Statuses and field limits
    validation.js      Draft validation, grouping, and escaping helpers
    storage.js         localStorage adapter, JSON import/export parsing, memory fallback
    store.js           Observable state with persisted mutations
    icons.js           Inline SVG icons
    toast.js           Toast notifications
    focus-trap.js      Dialog focus trap and Escape handling
    modal.js           Create/edit ToDo dialog
    data-modal.js      Import / Export dialog
    app.js             UI controller: tabs, drag and drop, actions
    views/             Board, list, archive, and loading/error renderers
tests/                 node:test suites for validation, storage, store, and script wiring
```

All scripts are classic (non-module) scripts loaded in dependency order at the bottom of `src/index.html`, so the app works when opened straight from `file://`.

## Tests

Tests are optional and need Node.js 18+:

```bash
node --test
# or: npm test
```

The suite covers draft validation (including optional Notes), JSON export/import parsing and required Notes validation, localStorage persistence and fallbacks, store mutations and archive rules, atomic imports, and that every script referenced by `index.html` loads in order.
