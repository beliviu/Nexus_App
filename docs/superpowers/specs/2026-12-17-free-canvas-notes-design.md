# Free page: a blank-paper way to take notes in Study

Chosen by the owner on 2026-12-17 ("gas pilihan 1"). Phase A (typed blocks and
connectors) is built first; phase B (handwriting) comes later and this design
leaves room for it.

## Intent

A Study note is a document that only grows downward, like Word. The owner wants
the opposite for some notes: a blank sheet where a table can sit beside another
table, text can go anywhere, and boxes can be joined by lines for a mind map,
with no layout planned beforehand. They mostly use a tablet.

Notes written the usual way stay exactly as they are. A **Free page** is a second
kind of note, picked when the note is created.

## Goals

- Pan and zoom a large blank surface, with a finger on a tablet or a mouse.
- Put blocks anywhere: text, table, callout, checklist, sticky. Move and
  resize them. Several blocks can sit side by side.
- Join any two blocks with a line (optional label) for mind maps. Adding a
  connected child block takes one tap.
- Blocks use the same editor as normal notes (bold, lists, links, math, tables).
- The sheet can look like four kinds of paper, switchable at any time: follows
  the app theme, transparent, plain white (HVS) or lined (see *Paper*).
- Everything the owner already uses on a note keeps working on a Free page:
  autosave, the "saved on another device" protection, offline reading,
  Summarise, Questions, search, links between notes, the Mind Palace reader.
- Room is left in the data for handwriting (phase B) so it needs no rewrite.

## Non-goals (phase A)

- Handwriting or drawing, images, PDFs, shapes other than lines.
- Turning an existing Page into a Free page, or back.
- Several people editing at once.
- A fixed paper size or printing layout.

## Anti-goals

A feature that works but feels like a drawing program to operate: heavy toolbars,
tiny touch targets, or pan gestures that fight with typing. It must not change,
migrate or risk any existing note.

## Constraints found in the code

- A note's `body` is a jsonb object (database limit 500,000 bytes, the app stops
  at `limits.noteBodyBytes` = 450,000). Nothing requires it to be a Tiptap
  document, so a Free page needs **no table change**.
- Autosave (`useNoteEditor`) saves `{ title, body, plain_text }` with
  "where version = what I loaded". It is reused unchanged.
- Everything server-side that reads notes (`study-summary`, `study-quiz`,
  `study-tree`) reads `plain_text`, never `body`. If a Free page produces good
  `plain_text`, those features work without server changes.
- The pieces that do read `body` as a Tiptap document: `documentToPlainText`,
  `withSummary` / `hasSummary` (Summarise), `NoteReader` and `ReadingPanel`
  (Mind Palace), `NoteEditor` (the Page editor). Each needs a Free page branch.
- `@xyflow/react` (React Flow) is already installed and used by the Knowledge
  Tree, so pan, zoom, pinch, drag, resize and connections are available.
- `TableKit`, `TaskList`, `Callout`, math, link and (since the calculator work)
  `Numbers` extensions already exist in `src/features/study/editor/extensions`,
  and `buildExtensions` assembles them. Blocks use that same function so number
  formatting and sums behave as in a Page. The calculator panel
  (`CalculatorPanel`) works on one editor, so on a Free page it attaches to the
  block being edited and is hidden when no block is in edit mode.

## Approaches considered

| | Way | Trade-off |
|---|---|---|
| **1 (picked)** | A new shape of `body` in the same note table, drawn with React Flow | No migration; all existing saving, conflict, offline, search and AI features reuse. One JSON blob per note (450 KB cap); two devices conflict per note, not per block. |
| 2 | A table with one row per block | Per-block saves and conflicts, but a migration, access rules and a sync layer, far more than a personal notebook needs. |
| 3 | One document with Notion-style columns | Quick, but only a rigid grid: no tilted tables, no mind map. Does not meet the request. |

Engine: React Flow (already in the app). tldraw was ruled out for weight and
licence; a hand-made canvas would re-build touch gestures that React Flow has.

## The data

A Free page is recognised by `body.type === 'canvas'` (a Page has `type: 'doc'`).

```js
{
  type: 'canvas',
  v: 1,
  blocks: [{
    id,                    // crypto.randomUUID()
    kind,                  // 'text' | 'table' | 'callout' | 'checklist' | 'sticky'
    x, y,                  // position on the sheet, in sheet pixels
    w,                     // width; height always follows the content
    color,                 // sticky and callout only, from the sticky-note palette
    role,                  // optional: 'summary' marks the block Summarise wrote
    doc,                   // a small Tiptap document (see below)
  }],
  links: [{ id, from, to, label }],   // block ids; label optional
  paper,                              // 'theme' (default) | 'transparent' | 'hvs' | 'lined'
  viewport: { x, y, zoom },           // where the owner was looking
  ink: [],                            // reserved for phase B; always empty in A
}
```

- Each block's `doc` is a Tiptap document limited to what the kind needs: `text`
  (paragraphs, headings, lists, links, math), `table` (one table), `callout`,
  `checklist` (a task list), `sticky` (plain paragraphs).
- Height is not stored (it follows the text), so it cannot go stale.
- Limits: 300 blocks and 500 links per page; the byte limit applies to the whole
  body. At 80% of the limit the page says so; at 100% adding blocks is refused
  with an explanation (nothing already written is lost).
- `viewport` is stored with the next save but panning alone never triggers one.

## Behaviour

**Opening and creating.** The new-note dialog offers *Page* (default, as today)
or *Free page*. A Free page opens on an empty dotted sheet with a short hint.
The page title field stays above the sheet.

**Adding blocks.** Double-tap (or double-click) an empty spot to make a text
block there and start typing. A toolbar adds the other kinds at the centre of
the view. New blocks never land on top of another one.

**Editing.** Tap a block to select it; tap again (or start typing) to edit.
Only the block being edited has a live editor; all others are drawn read-only
from their saved document, which keeps a big sheet light. While editing,
dragging inside the block selects text and does not move the block or pan the
sheet. A small handle on the block's edge moves it.

**Selecting.** Drag on empty paper to pan (touch) or box-select (mouse with
Shift); several blocks move together. Selected blocks can be duplicated,
recoloured (sticky and callout) and deleted.

**Resizing.** Dragging a corner changes the width (min 160, max 900).

**Connections.** A selected block shows a small "+" on each side. Tapping "+"
makes a new text block on that side, already connected (the mind-map move).
Dragging from the "+" onto another block connects the two instead. Tapping a
line selects it so its label can be typed or the line deleted. Deleting a block
deletes its lines.

**Navigating.** Pinch or Ctrl+scroll zooms (25% to 200%); scroll or one-finger
drag pans. A *Fit* button frames everything. Arrow keys move a selected block,
Delete removes it, Enter edits it.

**Undo and redo.** The page keeps its own history (100 steps) for adding,
deleting, moving, resizing, recolouring and connecting. Typing inside a block
uses that block's own undo while it is being edited.

**Paper.** A button in the toolbar picks how the sheet looks. It is saved with
the note and can be changed whenever; it is a normal change, so it can be undone.
New pages start as *Theme*, or as the style last picked on this device.

| Style | Sheet | Blocks |
|---|---|---|
| **Theme** (default) | Follows light or dark theme, with faint dots to show where you are | Card background, as theme |
| **Transparent** | No paper: the world or wallpaper behind the app shows through | Frosted, semi-opaque cards so text stays readable on busy wallpapers |
| **HVS** | A plain white sheet with dark ink, in light and dark theme alike, like a sheet of printer paper | No card: text sits on the paper; tables keep their borders; sticky and callout keep their colours |
| **Lined** | Pale ruled paper: horizontal blue lines and a red margin line, in either theme | Like HVS |

The ruled lines and dots are drawn inside the zoomable layer, so they move and
scale with the paper. On HVS and Lined the text colour is fixed to dark ink so
it stays readable in the dark theme. The paper style is part of the page only: the
Mind Palace reader and the Page editor are unaffected.

**Saving.** Every structural change and every text edit calls the same
`change({ title, body, plain_text })` as a Page, so autosave, conflict notice
and offline behave identically.

## How the existing features adapt

- **plain_text.** `canvasToPlainText(body)` reads the blocks in reading order
  (rows by `y`, left to right within a row, with a tolerance so slightly
  uneven blocks stay in one row), separated by blank lines, then appends a
  *Connections* section ("A → B (label)", each end named by the block's first
  line). Capped to the 100,000 character database limit. Search, Questions,
  Summarise and the Knowledge Tree generator therefore need no server change.
- **Summarise.** The summary goes in as a callout block with `role: 'summary'`
  above the top-left of the existing blocks; a second run replaces that block
  (the Page equivalent is `withSummary` / `hasSummary`).
- **Mind Palace reader.** A Free page is shown read-only as its blocks stacked
  in reading order, each drawn by the same read-only renderer.
- **Links.** Links inside text blocks (to the web or to another note) behave as
  in a Page.
- **Course list.** A Free page shows a small icon next to its title; its preview
  is the first lines of `plain_text`, as for any note.
- **Existing notes.** Never rewritten. A Page is anything that is not
  `type: 'canvas'`.

## Safety for old copies of the app

A device still running a build from before this feature would open a Free page
as a broken document and could save an empty one over it. Two guards:
the studio page decides the editor from `body.type`, and a small migration adds
a database trigger that refuses any update changing a canvas body into a
non-canvas one. That is the only database change in phase A and it is optional
hardening, not needed for the feature to work.

## Phase B: handwriting (not built now)

`body.ink` is reserved. Strokes would be stored as simplified point lists drawn
in a layer above the sheet, using pen input (`pointerType === 'pen'`) so a
resting palm is ignored, with an eraser and a few colours. Ink grows a note
quickly, so phase B probably needs the byte limit raised by one migration (the
`pg_column_size(body) <= 500000` check) and a size meter. It is designed when it
is built.

## Testing

Pure modules, tested with `node --test` like the other features: creating and
validating a canvas body, reading order and the *Connections* text, the undo
history, placing a new block without overlap, the summary block, and
normalising the paper style (anything unknown becomes `theme`). The
app is built (`npm run build`) and the sheet checked on a touch-sized viewport in
a real browser where the app's Study screens can run (they need a Supabase
account; if that cannot be arranged, a small test page that mounts the canvas
alone is used). Touch behaviour on the owner's tablet is the final check.

## Decisions I made (open to change)

- The interface says **Free page**.
- Kind is chosen at creation and fixed (no conversion in phase A).
- Height follows content; only width is stored.
- Mouse wheel pans, Ctrl or pinch zooms.
- Limits of 300 blocks, 500 links.
- The summary appears as a callout block.
- Paper styles are the four above; no custom colours, images or grid paper in phase A.
- On HVS and Lined the sheet stays light in the dark theme (it is paper).
- The reader in the Mind Palace is a simple stacked view, not a miniature of the sheet.
- The optional guard trigger migration above.

## Left to the builder

The exact toolbar layout and icons; the sticky and callout colour palette (reuse
the one the Knowledge board already has); the look of the dots, ruled lines and HVS
sheet in light and dark themes, and the frosted cards on Transparent; the precise tolerance for reading-order rows; how the "+" handles and
the move handle are drawn at touch size; keeping React Flow's own gestures from
fighting with the text editor inside a block.
