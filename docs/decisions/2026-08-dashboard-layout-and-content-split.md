# The dashboard splits layout from content

**Question**

§24's dashboard needs two things: *which widgets are on screen, where, and how big*
(§25's `DashboardWidget`), and *what each widget says*. Do they travel together?

**Options tested**

- *One endpoint returning widgets and their content together*: rejected. The widget list
  lives on the persona (`UserPreferences.dashboardWidgets` — see
  [dashboard widget ownership](2026-08-dashboard-widget-ownership.md)), and the
  application already has the persona from `IdentityProvider`. Returning it again would
  give one list two sources that can disagree.
- *One request per widget*: rejected. The widgets overlap heavily — the digest counts
  exactly what Today and Recent Progress list — so separate derivations over separate
  clock readings could contradict each other on screen. Built and confirmed: the digest
  saying "5 tasks are overdue" beside a Today widget listing five rows is only reliable
  because both come from the same `DashboardService.load` call.
- *Layout from the persona, content from one `GET /api/dashboard`*: chosen.

**What we learned**

Switching persona in the browser (Demo → Alex → Sam — by hand, via the `localStorage` key,
since Slice 12 owns the switcher) changed the dashboard completely with no server-side
layout concept at all, and the query the store sent changed with it
(`?upcomingDays=14` for Alex's fortnight-horizon Upcoming widget). The store never learns
what a widget's `config` means: each registry definition exposes an optional `queryFrom`,
so Upcoming's `days` and Recent Progress's `days` become two different query members
without the store knowing either exists.

The same split makes an unbuilt widget honest rather than broken. A persona carrying
`calendar` (Slice 18) renders "The calendar widget is not built yet" instead of a blank
tile — verified in the browser by unhiding Sam's calendar widget in `data.json`.

**Current decision**

Layout comes from `IdentityProvider`. Content comes from one `GET /api/dashboard` with
two optional range parameters. `DashboardWidgetDefinition.queryFrom` is the only place a
widget's config is interpreted.

**Confidence**

High for the split. Medium for the single endpoint — it is right while every widget reads
projects and tasks, and would need revisiting if a widget ever wanted something expensive
that most dashboards do not show.

**Revisit when**

Slice 13 adds Recent Agent Activity and Slice 18 adds Calendar. If either needs data the
rest of the dashboard does not, the single-request rule is what bends first.

**Amended, 2026-12-07 — Slice 85.1 R5.** A row's last tile fills the row, and §25's presets are minimum spans. `tileSpans` (`apps/web/src/app/features/dashboard/tile-spans.ts`) packs the tiles into rows of twelve in the person's order; a tile that does not fit closes its row, and the last tile of every row, the final row included, stretches to the grid's edge (C85-L1-001: Demo's wide, medium, medium… order left almost every row one tile and a hole). Nothing is reordered; the phone rule (every tile twelve) is unchanged. Demo's Fun Fact is small and last (C85-L1-002), so the work comes first on a phone too. Spec §25 carries a dated note. See [Slice 85.1](../roadmap/completed/85.1-comb-fixes-2.md).
