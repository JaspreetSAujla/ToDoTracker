# ToDoTracker

A dark-mode To Do list tracker with a drag-and-drop board (**Table View**), a grouped **List View**, and an archive. Built with plain HTML, CSS, and JavaScript — no build step, no dependencies, and no server.

## Run

Open `src/index.html` in a browser (double-click it, or drag it into a browser window). That's it.

Your ToDos are saved automatically in this browser on this device. Use **Import / Export** in the top-right corner to:

- **Export** your ToDos as `current_todos` and `archived_todos` files in JSON or CSV — choose the format from each Export dropdown (keep them in `./toDos/` as a backup). Export file names include the local export date as a `yyyymmdd` suffix, e.g. `current_todos_20261231.json`.
- **Import** either or both files back into the browser as JSON or CSV — choose the format from the Import dropdown first, then select the matching files. Dated names and the older undated names (e.g. `current_todos.json`) are both accepted. Importing replaces the matching list in the browser after a confirmation step.

Browsers do not let a local HTML file write to disk silently, so the files in `./toDos/` are updated through Export rather than automatically. The exported JSON and CSV formats match what Import expects.

## Features

- **Table View** with four status columns: To Do, In Progress, In Review, Done
- **Drag and drop** cards to reorder them within a column, or drop between cards in another column to move them there and update their status
- **List View** tab showing the same ToDos grouped under the same four status headings, with the same drag-and-drop reordering and cross-section moves
- **New ToDo** opens a pop-up with required Title and Description and optional Notes; new ToDos start in To Do
- **Click a card or list row** to open it in a pop-up where Title, Description, Notes, and Status are all editable
- **Done ToDos can be archived or deleted** from the pop-up
- **Archived tab** listing archived ToDos in the order they were archived (least recently archived at the top, most recently archived at the bottom), with Restore (back to Done) and Delete actions
- **Import / Export** dialog with JSON and CSV format dropdowns for backing up and loading date-stamped `current_todos` and `archived_todos` files
- Dark colour scheme by default, keyboard-accessible tabs, focus-trapped modals, and a responsive layout

## Data

Every ToDo has exactly four fields: `title`, `status`, `description`, and `notes`. `notes` may be an empty string; exported files always include it, and imported files must include all four fields. Field limits are 200 characters for `title`, 5000 for `description`, and 10000 for `notes`. The order of items in each column/section is saved in the array order of the current ToDos, so reordering is preserved across reloads and in JSON/CSV exports. Archived ToDos keep their archive order in the exported archived array.

JSON exports use a pretty-printed array of ToDo objects. CSV exports start with the header row `title,status,description,notes`; fields containing commas, quotes, or newlines are quoted using standard RFC 4180 rules. CSV imports require that header row (columns may appear in any order) and apply the same field validation as JSON. Archived imports are treated as `Done` in both formats.

| File | Contents |
| --- | --- |
| `./toDos/current_todos_yyyymmdd.json` | Exported active ToDos shown on the board |
| `./toDos/archived_todos_yyyymmdd.json` | Exported archived ToDos |
| `./toDos/current_todos_yyyymmdd.csv` | Exported active ToDos in CSV format |
| `./toDos/archived_todos_yyyymmdd.csv` | Exported archived ToDos in CSV format |

Here `yyyymmdd` is the local calendar date at export time, for example `current_todos_20261231.json`.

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
    storage.js         localStorage adapter, JSON/CSV import/export parsing, memory fallback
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

The suite covers draft validation (including optional Notes), JSON and CSV export/import parsing and required Notes validation, localStorage persistence and fallbacks, store mutations, drag-and-drop reordering (including cross-status moves), archive rules and archive ordering, atomic imports, view markup, and that every script referenced by `index.html` loads in order.
