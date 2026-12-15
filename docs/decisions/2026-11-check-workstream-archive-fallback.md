# Verify the workstream Archive fallback in Slice 82.1

**Question**

Should Slice 82.1 check the workstream Archive fallback?

**Options tested**

Keep the note in the friction log alone, or check it with the incorrect Archive links.

**What we learned**

Step 4b observed a workstream’s Archive address silently showing its canvas. The note has no finding verdict yet.

**Current decision**

User decision, 2026-11-26, [Slice 82 Gate 3](../roadmap/70-ui-ux/comb-82/gate3.md#gate-3-answers).

Slice 82.1 checks a workstream’s own `/pages/archive` fallback alongside the incorrect Archive links (`note-2026-11-26-001`). A finding and severity require verification in that slice.

**Confidence**

The user approved this decision at Gate 3. The comb measurements remain the evidence for that gate.

**Revisit when**

Slice 82.1 reproduces the behavior and can classify it from evidence.

**Amended, 2026-12-02 (Slice 82.3, verified).** Verified at `96507ba` and again at the `a131e37` baseline: a
typed workstream `/pages/archive` is not silent; it redirects to the Work canvas with "“Garden” is a workstream
with a single canvas, so it has no pages." The note **partly stands**, as S3: the one silent path was a fallback
onto the page already shown (Open source to a switched-off page from that page), and the notice did not say
where Archive is. Slice 82.3 R1.3 makes every redirect notice, and R1.4 adds "Archive is &lt;root&gt;’s: choose
Open archive under More." The redirect itself stays, as [Archive is always visitable](2026-10-archive-is-always-visitable.md)
decided.
