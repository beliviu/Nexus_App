# Free Page (Blank-Canvas Notes) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a second kind of Study note, the Free page: a pan/zoom sheet of movable text, table, callout, checklist and sticky blocks joined by lines, in four paper styles, with every existing note feature still working.

**Architecture:** A Free page is a note whose `body` is `{ type: 'canvas', … }` (no table change). Pure modules own the data (`canvasModel`, `canvasOps`, `canvasText`, `canvasHistory`, `canvasSummary`) and are tested with `node --test`. React Flow (already installed) draws the sheet; each block shows its saved Tiptap document read-only and mounts a live editor only while edited. The existing autosave hook, conflict handling, offline cache and server AI functions are reused unchanged because they only need `body` (any object) and `plain_text`.

**Tech Stack:** React 19, `@xyflow/react` 13, Tiptap 3 (existing `buildExtensions`), Vite, `node --test` for pure modules, Playwright for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-17-free-canvas-notes-design.md`

## Global Constraints

- A Free page is recognised by `body.type === 'canvas'`; anything else is a Page. Existing notes are never rewritten.
- Body shape: `{ type:'canvas', v:1, blocks:[{id,kind,x,y,w,color?,role?,doc}], links:[{id,from,to,label?}], paper, viewport:{x,y,zoom}, ink:[] }`; `kind` ∈ `text|table|callout|checklist|sticky`; `paper` ∈ `theme|transparent|hvs|lined`, unknown becomes `theme`; `ink` is always `[]` in phase A.
- Height is never stored; only width (min 160, max 900).
- Limits: 300 blocks, 500 links, body ≤ `limits.noteBodyBytes` (450,000), warn at 80%, refuse adding at 100%; `plain_text` ≤ `limits.notePlainText` (100,000).
- Zoom 25%–200%. Undo history 100 steps. Mouse wheel pans, Ctrl/pinch zooms. UI text is English; the interface name is "Free page".
- Block `doc` is a small Tiptap document built with the existing `buildExtensions`; sticky/callout colours come from `noteColors` in `src/lib/productivityValidation.js`.
- Summary block: a `callout` block with `role:'summary'`, placed above the top-left of existing blocks; a second run replaces it.
- HVS and Lined keep a white/pale sheet with fixed dark ink in the dark theme; Transparent uses frosted semi-opaque cards.
- Panning alone never triggers a save; `viewport` is stored with the next real save.
- Run pure tests with `node --test src/features/study/canvas/` (and `src/features/study/utils/`); build with `npm run build`.

## Review Focus

1. A corrupt or half-written canvas body (missing arrays, links to deleted blocks, NaN or huge coordinates, unknown kind or paper) must open and repair itself, never crash the studio. Owned by Task 1.
2. A big page must not make saving fail forever: `plain_text` is cut at 100,000 characters and the byte limit refuses new blocks instead of letting the database reject the save. Owned by Tasks 1 and 2.
3. Deleting a block removes its lines, and undo brings both back. Owned by Tasks 1 and 3.
4. Blocks at the same height or far from the origin (negative coordinates, 100,000 px away) read in a stable order and "Fit" still frames them. Owned by Tasks 2 and 6.
5. An old app copy or a `{}` body (the database default) must never be mistaken for, or overwrite, a canvas. Owned by Tasks 1 and 9.

---

## File Structure

Create (all under `src/features/study/canvas/` unless noted):
- `canvasModel.js` — constants, `emptyCanvas`, `isCanvasBody`, `normalizeCanvas`, `blockDocFor`, `canvasBytes`.
- `canvasOps.js` — pure edits that return a new body.
- `canvasText.js` — `canvasToPlainText`, `blockTitle`.
- `canvasHistory.js` — undo/redo stack.
- `canvasSummary.js` — summary block for a canvas.
- `useCanvasBody.js` — React state + history around the pure modules.
- `CanvasEditor.jsx`, `BlockNode.jsx`, `BlockEditor.jsx`, `CanvasToolbar.jsx`, `LinkEdge.jsx`, `PaperLayer.jsx`, `CanvasReader.jsx`.
- `src/styles/study-canvas.css` (imported the way `study-tree.css` is).
- `canvas-harness.html` (repo root, dev-server only; not a build input) + `src/features/study/canvas/harness.jsx`, and `scripts/canvas-smoke.mjs`.
- `supabase/migrations/20261217000024_canvas_guard.sql`.
- Tests next to each pure module: `canvasModel.test.js`, `canvasOps.test.js`, `canvasText.test.js`, `canvasHistory.test.js`, `canvasSummary.test.js`.

Modify: `src/features/study/utils/noteText.js`, `utils/noteSummary.js`, `services/studyService.js`, `services/summaryService.js`, `hooks/useCourseNotes.js`, `pages/StudyCoursePage.jsx`, `components/CourseNotes.jsx`, `pages/KnowledgeStudioPage.jsx`, `library/NoteReader.jsx`, `library/ReadingPanel.jsx`.

---

### Task 1: Canvas data model and edits

**Files:**
- Create: `src/features/study/canvas/canvasModel.js`, `canvasOps.js`
- Test: `src/features/study/canvas/canvasModel.test.js`, `canvasOps.test.js`

**Interfaces:**
- Produces (`canvasModel.js`):
  `canvasKinds`, `paperStyles`, `canvasLimits = { blocks:300, links:500, minWidth:160, maxWidth:900, bytes }`;
  `emptyCanvas(paper = 'theme') -> body`; `isCanvasBody(body) -> boolean`;
  `normalizeCanvas(body) -> body` (always valid, never throws); `blockDocFor(kind) -> tiptapDoc`;
  `defaultWidth(kind) -> number`; `canvasBytes(body) -> number`; `sizeState(body) -> 'ok'|'warn'|'full'`.
- Produces (`canvasOps.js`, all pure, never mutate, return a new body unless noted):
  `addBlock(body, { kind, at?:{x,y}, color? }) -> { body, id } | null` (null when at a limit);
  `moveBlocks(body, ids, dx, dy)`; `resizeBlock(body, id, width)`; `setBlockDoc(body, id, doc)`; `setBlockColor(body, id, color)`;
  `removeBlocks(body, ids)` (also removes their links); `duplicateBlocks(body, ids) -> { body, ids }`;
  `addLink(body, from, to) -> body` (ignores self-links, duplicates, unknown ids, over-limit);
  `setLinkLabel(body, id, label)`; `removeLink(body, id)`; `addChild(body, fromId, side:'left'|'right'|'top'|'bottom') -> { body, id } | null`;
  `setPaper(body, paper)`; `setViewport(body, viewport)`; `freeSpot(body, at, width) -> {x,y}` (nearest spot not overlapping an existing block, using an estimated height per block).

- [ ] **Step 1: Write failing tests** `canvasModel.test.js`: `isCanvasBody({type:'canvas'})` true; false for `emptyDoc()`, `{}`, `null`, arrays. `normalizeCanvas` on `{type:'canvas', blocks:[{id:'a',kind:'bogus',x:NaN,y:1e12,w:5,doc:null}], links:[{id:'l',from:'a',to:'gone'},{id:'l2',from:'a',to:'a'}], paper:'neon'}` returns one `text` block with finite x/y clamped to ±1,000,000, `w` clamped to 160, a valid doc, no links, `paper:'theme'`, `ink:[]`, `v:1`; it also fixes duplicate block ids and non-array `blocks`/`links`. `blockDocFor('table')` is a table of 3 rows × 3 columns with a header row; `'checklist'` holds one empty task item; every kind's doc has `type:'doc'`. `sizeState` returns `warn` at 80% of `canvasLimits.bytes` and `full` at 100%.
- [ ] **Step 2: Write failing tests** `canvasOps.test.js`: `addBlock` places a second block at the same `at` without overlapping the first; returns `null` at 300 blocks and when `sizeState` is `full`; `removeBlocks` drops the block's links and leaves other links; `duplicateBlocks` copies blocks and links between duplicated blocks with new ids; `addLink` refuses a self-link, a duplicate pair (either direction counts as duplicate) and an unknown id; `addChild(body,id,'right')` creates a new text block to the right of the source, linked from it; every op leaves its input object unchanged (compare `JSON.stringify` before/after).
- [ ] **Step 3: Run** `node --test src/features/study/canvas/` → fails (modules missing).
- [ ] **Step 4: Implement both modules** per the Interfaces. `normalizeCanvas` is the single place that repairs data; every op calls it on its result. Ids are `crypto.randomUUID()`. `freeSpot` scans outward in 40 px steps from `at`; height estimate = 56 + 24 × (text lines in `doc`, min 2).
- [ ] **Step 5: Run** `node --test src/features/study/canvas/` → all pass.
- [ ] **Step 6: Commit** `git add src/features/study/canvas && git commit -m "feat: free page data model and edits"`.

### Task 2: Reading order and plain text

**Files:**
- Create: `src/features/study/canvas/canvasText.js`; Test: `canvasText.test.js`
- Modify: `src/features/study/utils/noteText.js`; Test: `src/features/study/utils/noteText.test.js`

**Interfaces:**
- Consumes: `normalizeCanvas`, `isCanvasBody` (Task 1); `documentToPlainText(doc)` (existing).
- Produces: `canvasToPlainText(body) -> string`; `blockTitle(block) -> string` (first non-empty line, ≤ 60 chars, `''` if none); in `noteText.js`: `bodyToPlainText(body) -> string` (canvas → `canvasToPlainText`, otherwise `documentToPlainText`).

- [ ] **Step 1: Write failing tests.** Two blocks side by side (same `y`, x 0 and 400) read left to right; a block 30 px lower than its neighbour still counts as the same row (tolerance 60 px) while one 200 px lower is a new row; equal `x` and `y` keep a stable order (by id); negative and 100,000-px coordinates sort correctly; blocks are separated by a blank line; the text ends with `Connections:` and one `A → B` line per link using `blockTitle` (label appended as `(label)`), omitted when there are no links; output is truncated to `limits.notePlainText` characters; an empty canvas gives `''`. `bodyToPlainText` of a normal doc equals `documentToPlainText` of it and of `{}` is `''`.
- [ ] **Step 2: Run** `node --test src/features/study/canvas/canvasText.test.js src/features/study/utils/noteText.test.js` → fails.
- [ ] **Step 3: Implement.** Rows are formed by sorting on `y` and starting a new row when `y` differs from the row's first block by more than 60. Cut the `Connections` section first when over the limit, then the tail of the text.
- [ ] **Step 4: Run** the same command → passes.
- [ ] **Step 5: Commit** `git commit -am "feat: free page plain text in reading order"` (after `git add` of new files).

### Task 3: Undo and redo

**Files:**
- Create: `src/features/study/canvas/canvasHistory.js`; Test: `canvasHistory.test.js`

**Interfaces:**
- Produces: `createHistory(limit = 100) -> { push(snapshot), undo(current) -> snapshot|null, redo(current) -> snapshot|null, canUndo(), canRedo(), clear() }`. `push` records the state *before* a change and clears redo; `undo(current)` returns the previous snapshot and remembers `current` for redo.

- [ ] **Step 1: Write failing tests:** undo then redo returns the same objects; a new `push` after an undo drops the redo stack; the 101st push forgets the oldest; empty history returns `null`; **with Task 1 ops:** `removeBlocks` on a linked block, then undo, restores the block and its link (deep-equal to the original).
- [ ] **Step 2: Run** `node --test src/features/study/canvas/canvasHistory.test.js` → fails.
- [ ] **Step 3: Implement** with two arrays of snapshots (whole bodies; they share structure because ops are pure).
- [ ] **Step 4: Run** → passes.
- [ ] **Step 5: Commit** `git commit -m "feat: free page undo history"`.

### Task 4: Summary on a canvas

**Files:**
- Create: `src/features/study/canvas/canvasSummary.js`; Test: `canvasSummary.test.js`
- Modify: `src/features/study/utils/noteSummary.js`, `services/summaryService.js`, `library/ReadingPanel.jsx`

**Interfaces:**
- Consumes: `summaryBlock(summary)` (existing, returns a callout node), `normalizeCanvas`.
- Produces: `withCanvasSummary(body, summary) -> body`; `hasCanvasSummary(body) -> boolean`; in `noteSummary.js`: `bodyHasSummary(body) -> boolean` and `bodyWithSummary(body, summary) -> body`, each dispatching on `isCanvasBody`.

- [ ] **Step 1: Write failing tests:** summarising a canvas adds one `callout` block with `role:'summary'` whose `x` is the left-most existing block's `x` and whose bottom sits above the top-most block's `y` (it may be negative); a second summary replaces it (still one summary block); other blocks and links are untouched; an empty canvas still gets the block at `{x:0,y:0}`. `bodyWithSummary` on a normal doc equals `withSummary`.
- [ ] **Step 2: Run** `node --test src/features/study/canvas/canvasSummary.test.js` → fails.
- [ ] **Step 3: Implement.** Block width 360; place at `y = topMost.y - estimatedHeight - 40`. Switch `summaryService.js` (line using `withSummary(note.body, summary)` and `documentToPlainText(body)`) and `ReadingPanel.jsx` (`hasSummary(note.body)`, `documentToPlainText(note.body)`) to `bodyWithSummary`, `bodyHasSummary`, `bodyToPlainText`.
- [ ] **Step 4: Run** `node --test src/features/study/` → passes (existing tests included); `npm run build` succeeds.
- [ ] **Step 5: Commit** `git commit -m "feat: summarise works on free pages"`.

### Task 5: Creating Free pages and spotting them in the course list

**Files:**
- Modify: `src/features/study/services/studyService.js`, `hooks/useCourseNotes.js`, `pages/StudyCoursePage.jsx`, `components/CourseNotes.jsx`, `pages/MindPalacePage.jsx` (no change expected, verify `createNote` call still works)
- Test: `src/features/study/services/studyService.test.js` (pure helper only)

**Interfaces:**
- Consumes: `emptyCanvas` (Task 1), `emptyDoc` (existing).
- Produces: `studyService.createNote(userId, { course_id, topic_id?, title?, kind? })` where `kind` is `'doc'` (default) or `'canvas'`; `emptyBodyFor(kind) -> body` exported from `studyService.js`; `studyService.listCanvasNoteIds(courseId) -> Promise<string[]>` using `.eq('body->>type', 'canvas')` (needs no migration); `useCourseNotes(courseId)` gains `canvasIds: Set<string>` and its `createNote(input)` passes `kind` through; `NoteRow` takes `isCanvas` and shows a `PanelsTopLeft` icon.

- [ ] **Step 1: Write failing test** for `emptyBodyFor`: `'canvas'` → `isCanvasBody` true; `'doc'` and `undefined` → `{type:'doc',content:[]}`.
- [ ] **Step 2: Run** `node --test src/features/study/services/studyService.test.js` → fails (if the module cannot import in plain Node because of the Supabase client, move `emptyBodyFor` to `utils/noteText.js` and test it there).
- [ ] **Step 3: Implement** the service changes and `canvasIds` loading (fetched alongside the list, failure ignored so the list still shows). In `StudyCoursePage.jsx` keep **New note** as is and add a secondary **New free page** button beside it, and a second small icon button on each topic (`newNote(topic.id, 'canvas')`); `newNote(topicId, kind)` forwards `kind`. This replaces the spec's "choice in the new-note dialog" with two buttons so the usual path stays one tap.
- [ ] **Step 4: Run** the test and `npm run build` → pass.
- [ ] **Step 5: Commit** `git commit -m "feat: create free pages from a course"`.

### Task 6: The sheet: pan, zoom, paper, read-only blocks, saving

**Files:**
- Create: `CanvasEditor.jsx`, `BlockNode.jsx`, `PaperLayer.jsx`, `CanvasToolbar.jsx` (paper menu, Fit, undo/redo buttons wired but ops come in Task 7), `useCanvasBody.js`, `src/styles/study-canvas.css`, `canvas-harness.html`, `harness.jsx`, `scripts/canvas-smoke.mjs`
- Modify: `pages/KnowledgeStudioPage.jsx`

**Interfaces:**
- Consumes: Tasks 1–3; `buildExtensions`; `NoteReader`-style read-only rendering for a block `doc`.
- Produces: `useCanvasBody(initialBody, onChange) -> { body, apply(next, { record = true } = {}), undo(), redo(), canUndo, canRedo }` — `apply` takes a new body from a Task 1 op, records the old one in history unless `record:false`, calls `onChange(body)`; `viewport` changes use `setViewportSilently(viewport)` which updates state **without** calling `onChange`. `<CanvasEditor initialBody noteId courseId onChange(body) onReady(api) />` where `api = { applySummary(summary) }` is added in Task 9.

- [ ] **Step 1: Write the smoke script** `scripts/canvas-smoke.mjs` (Playwright, tablet viewport 1024×768, touch): opens `http://localhost:5199/canvas-harness.html`, which mounts `CanvasEditor` with an in-memory body and exposes `window.__canvas.getBody()`. First assertions (they fail now): the sheet and toolbar exist; choosing each paper style in the paper menu sets `data-paper` on the sheet and `getBody().paper`; Fit does not throw with blocks at `x:-100000` and `x:100000` (harness seeds them); no console errors.
- [ ] **Step 2: Run** the dev server (`npx vite --port 5199 &`) and `node scripts/canvas-smoke.mjs` → fails.
- [ ] **Step 3: Implement** `CanvasEditor` with `ReactFlow`: `panOnScroll`, `zoomOnPinch`, `zoomOnDoubleClick={false}`, `minZoom 0.25`, `maxZoom 2`, `onlyRenderVisibleElements`, `proOptions={{ hideAttribution:true }}`; one `block` node type (`BlockNode`) drawing the saved `doc` read-only at the block's width; `PaperLayer` draws dots (Theme, Transparent), plain (HVS) or ruled lines with a red margin line (Lined) inside the zoom layer; `data-paper` and CSS variables set per style (fixed dark ink for HVS and Lined, frosted card for Transparent); Fit uses `fitView` with padding; on first open apply the stored `viewport`. In `KnowledgeStudioPage.jsx`, choose by `isCanvasBody(note.body)`: canvas notes render `CanvasEditor` (via `lazy`) instead of `NoteEditor`, send `change({ title, body, plain_text: canvasToPlainText(body) })`, and use `bodyToPlainText` for `plainLength`; Page notes take the existing path untouched. Persist the last paper style in `localStorage` key `nexus.canvasPaper` for new pages.
- [ ] **Step 4: Run** `npm run build` and `node scripts/canvas-smoke.mjs` → pass; take a screenshot of each paper style in light and dark themes and look at them.
- [ ] **Step 5: Commit** `git commit -m "feat: free page sheet with paper styles"`.

### Task 7: Adding, editing, moving and resizing blocks

**Files:**
- Create: `BlockEditor.jsx`
- Modify: `BlockNode.jsx`, `CanvasEditor.jsx`, `CanvasToolbar.jsx`, `scripts/canvas-smoke.mjs`

**Interfaces:**
- Consumes: Tasks 1, 3, 6; `buildExtensions({ onEditMath, onLink })`, `CalculatorPanel` (existing).
- Produces: `<BlockEditor block onDoc(doc) onDone() />` — a live Tiptap editor limited per kind (`table`: the table document; `checklist`: task list; `sticky`: paragraphs only; `callout`; `text`: paragraphs, headings, lists, links, math), classes `nodrag nopan nowheel` while mounted; the calculator button of the toolbar acts on the block being edited and is hidden otherwise.

- [ ] **Step 1: Extend the smoke script** (fails first): double-tap an empty spot creates a text block there; typing "hello" and tapping elsewhere stores it in `getBody().blocks[0].doc` and the other blocks stay read-only; each toolbar button adds its kind; dragging the move handle changes `x`/`y` by the drag distance in sheet units at zoom 1 and at zoom 0.5; dragging the corner changes `w` and clamps to 160–900; selecting text inside an editing block does not move the block or pan the sheet; adding past 300 blocks shows the "page is full" message and adds nothing (harness seeds 300).
- [ ] **Step 2: Run** the script → fails.
- [ ] **Step 3: Implement.** Tap selects, second tap or typing edits; one `apply` per finished drag/resize (one history entry); text edits call `setBlockDoc` with `record:false` and are debounced 300 ms into one `apply`; new blocks come from `addBlock(..., { at })` (double-tap point or view centre via `screenToFlowPosition`); a message bar shows when `sizeState` is `warn` or `full`.
- [ ] **Step 4: Run** the script and `npm run build` → pass.
- [ ] **Step 5: Commit** `git commit -m "feat: add, edit, move and resize free page blocks"`.

### Task 8: Selection, delete, duplicate, colour, keyboard, undo/redo

**Files:**
- Modify: `CanvasEditor.jsx`, `CanvasToolbar.jsx`, `BlockNode.jsx`, `scripts/canvas-smoke.mjs`

**Interfaces:**
- Consumes: Tasks 1, 3, 6, 7.
- Produces: toolbar actions Delete, Duplicate, Colour (shown only for sticky/callout), Undo, Redo; keyboard Arrow (move 10 px), Delete/Backspace (when not editing), Enter (edit), Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z.

- [ ] **Step 1: Extend the smoke script** (fails first): box-select two blocks (Shift-drag with mouse) and move them together; delete a linked block → its lines vanish; Undo → block and line return; Redo removes them again; duplicate creates offset copies; Arrow moves by 10; the colour menu changes a sticky's `color`; Delete while typing in a block deletes text, not the block.
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement** with `selectionOnDrag` for mouse with Shift, one-finger drag on empty paper pans on touch; all actions go through `apply`; blocks are focusable with `aria-label` of `blockTitle`.
- [ ] **Step 4: Run** script and build → pass.
- [ ] **Step 5: Commit** `git commit -m "feat: free page selection, undo and keyboard"`.

### Task 9: Connections, mind-map "+" handles, summary and Mind Palace reader

**Files:**
- Create: `LinkEdge.jsx`, `CanvasReader.jsx`
- Modify: `CanvasEditor.jsx`, `BlockNode.jsx`, `pages/KnowledgeStudioPage.jsx`, `library/NoteReader.jsx`, `scripts/canvas-smoke.mjs`
- Create: `supabase/migrations/20261217000024_canvas_guard.sql`

**Interfaces:**
- Consumes: `addLink`, `addChild`, `setLinkLabel`, `removeLink` (Task 1); `withCanvasSummary` (Task 4).
- Produces: `<CanvasReader body label onNoteLink />` (read-only blocks stacked in reading order using the same renderer; links in blocks follow the `NoteReader` rules); `CanvasEditor`'s `onReady({ applySummary(summary) })`, used by `KnowledgeStudioPage.applySummary` for canvas notes (apply, then `await flush()`); `NoteReader` returns `CanvasReader` when `isCanvasBody(body)`.

- [ ] **Step 1: Extend the smoke script** (fails first): a selected block shows a "+" on each side; tapping the right "+" adds a connected child block to the right (`blocks.length` +1, `links.length` +1); dragging from a "+" onto another block links the two; tapping a line lets the label be typed and stored; deleting a line leaves both blocks; Summarise via `window.__canvas.applySummary(sample)` adds one summary callout and a second call replaces it.
- [ ] **Step 2: Run** → fails.
- [ ] **Step 3: Implement** `LinkEdge` as a React Flow custom edge (bezier, arrow at the end, label editor on tap); handles sized for touch (≥ 32 px hit area). Write the migration: a trigger function `public.study_notes_keep_canvas()` raising an exception when `old.body->>'type' = 'canvas'` and `new.body->>'type'` is distinct from `'canvas'`, attached `before update of body on public.study_notes`; no other schema change.
- [ ] **Step 4: Run** script; `npm run build`; `node --test src/features/study/`; confirm the SQL parses by reading it against the existing migration style (no database is available here).
- [ ] **Step 5: Commit** `git commit -m "feat: free page connections, summary and reader"`.

### Task 10: Final verification and handover

**Files:**
- Modify: `README.md` (one paragraph under Features), `docs/DATABASE.md` (the guard trigger)

- [ ] **Step 1:** Run `node --test src/features/study/ supabase/functions/_shared supabase/functions/whatsapp-bot supabase/functions/send-reminders/reminders.test.ts`, `npm run build`, and `node scripts/canvas-smoke.mjs` on a 1024×768 touch viewport and a 390×844 phone viewport; every command passes.
- [ ] **Step 2:** Open a Page note and a Free page back to back in the harness-free app path (`npm run dev`, demo mode if Study opens there) to confirm Page editing is unchanged; if Study cannot open without Supabase, state that plainly in the handover.
- [ ] **Step 3:** Update README and DATABASE docs, then commit `git commit -m "docs: free page"` and push to `main` as the owner asked for earlier features.
- [ ] **Step 4:** Tell the owner what to apply (`npx supabase db push --remote` for the guard migration, optional) and what only the tablet can confirm (touch pan versus typing, pinch zoom, pen later).
