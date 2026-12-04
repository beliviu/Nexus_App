# Mind Library and AI Knowledge Tree

Approved by the owner on 2026-12-04 ("gas A"), with the note: keep it simple.

## Intent

The Mind Palace read as "a house with things in it": nothing said *knowledge*.
It becomes a library you can walk into, and the Knowledge Tree gains a button
that lets NEXUS Core draft the tree from a course's notes.

- **Mind Palace** stores, browses and reads knowledge (notes).
- **Knowledge Tree** shows how knowledge connects (concepts).

## Approaches

| Way | Trade-off |
|---|---|
| **Low-poly 3D built in code (picked)** | Light, books come from real notes; lighting is simpler than concept art |
| Illustration with tap spots | Closest look, but needs supplied artwork and cannot grow with notes |
| Downloaded 3D models | Heavier, licensing, hard to make dynamic |

## Mind Palace

1. Outside: one Grand Library with a small courtyard (columns, lit windows,
   fountain, trees, lamps, floating book). No side buildings.
2. Inside: a domed hall with banners, reading tables and one bookshelf per
   course. A book is a note; topics are sections on the shelf.
3. Tapping a book moves the camera closer, highlights the book and opens a 2D
   reading panel: note text, related notes, Edit, Knowledge Tree.

The old world / building / room scene is removed. Concepts no longer appear as
objects in the palace.

Limits: Android phone at 360 px, repeated things instanced, render on demand,
no downloaded textures or models, reduced motion respected, a plain fallback
without WebGL.

## Generate Knowledge Tree

- Started only by a button, for one course. Note text goes to Gemini only then.
- New Edge Function `study-tree`; notes are read with the user's own session
  (row-level security). It saves nothing. Counts toward the daily AI limit.
- The server adds the course as the root and repairs the draft (duplicates,
  loops, unknown references).
- The user reviews: rename, leave out concepts, leave out cross links. Only
  Save writes, into the existing node and edge tables (no migration).
- Existing concepts with the same name are reused, never overwritten.

## Anti-goals

Heavy animation, game-like movement, auto-generation on save, AI writing
without review.
