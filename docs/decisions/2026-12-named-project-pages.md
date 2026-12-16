# Named pages in one project tree

**Question**

How can someone organize a project before deciding what counts as trackable work?

**Options tested**

The earlier tree replaced workspace navigation with one project's fixed tabs and a separate
workstream creation form. Slice 89 puts named canvases under expandable roots.

**What we learned**

A child canvas already has a stable URL, section ownership, history and archive behavior.
The project role can change without copying those records. Rollups need to distinguish
a page's own role from the tasks it contains.

**Current decision**

The sidebar keeps Home and other projects visible. The active root's plus asks for a name.
A base page has no work status controls. More → Make workstream enables tracking in place.
Todos includes the page's tasks immediately and the page itself after promotion. Journal
and Todos are reusable root-wide views. Project details opens the root archive in a dialog.
Existing page URLs still resolve for saved links. See §§23, 26, 30, 31 and 34.

**Confidence**

High on preserving links and content. Medium on whether people expect root-wide views on a child.

**Revisit when**

People want to scope a view to a branch or create a page nested under a workstream.
