<!-- plan id="86" status="planned" summary="The touch work the overhaul deferred: the hybrid-device touch query, a real-device check of 85.1 deviations 1 and 9, the non-Chromium header Tab order and the 320 More menu's scroll cue" -->
# Slice 86 — Touch and real-device follow-up

## Goal

Settle the touch questions that emulated Chromium could not answer: the overhaul's deferred touch work, checked on
real devices.

## Spec sections

§21, §22 (tokens and layering: the coarse-pointer section chrome and the More menu), §26 (the project workspace
header and its section tools), §67–§69 (the UI/UX protocol's touch evidence), §77 (design-first use on a real
device).

## Build

Created by [Slice 85.3](../completed/85.3-targeted-close-out.md) at step 5, as its Build ("Follow-up candidate") and
Open question 2 (a) said. The owner's answer at the close-out sheet (2026-12-12, decisions 5 and 6) kept CO85-003 and
the real-device check here. The open S2 records went to [Slice 85.4](../completed/85.4-close-out-fixes.md), not here.

- **The hybrid-device touch query.** `apps/web/src/app/features/projects/canvas-chrome/coarse-pointer.ts` decides
  touch section chrome from the primary pointer. A touchscreen laptop gets one answer for both inputs. 85.1 carried
  it (Medium), and 85.2 deferred it under its Open question 1 (a). Decide the JS mode and the 16 style rules together,
  checked on a real touchscreen laptop.
- **The real-device check of 85.1's deviations 1 and 9.**
  - *Deviation 1:* a tap on a frame's Section button while More or Pages is open closes the lift and opens the
    Section menu (F1's light-dismiss pass-through).
  - *Deviation 9:* in emulated Chromium, the first tap within about 700 ms of a touch resize produced no click.
  - In emulation at the close-out (`CX`, 375), deviation 1 behaved as described and deviation 9 did not reproduce
    (`close-out-85/recheck.json` `deviations`). The owner's optional phone check was not done.
  - Check both on a phone: open Kitchen, open More, tap a Section button; then rotate and tap More at once.
- **The non-Chromium header Tab order (85.1 deviation 5).** On desktop, history sits on the name row through
  `reading-flow`, with the DOM following the phone order. Browsers without `reading-flow` tab in DOM order.
- **The 320 More menu's scroll cue, CO85-003 (S3).** The menu is 439 px tall over 466 px of content. Only a last item
  cut by 22 px shows that it scrolls (`note-2026-12-09-002`;
  [`close-out-85/findings.json`](../70-ui-ux/close-out-85/findings.json), crop `CO85-003-320.png` on the
  [close-out sheet](../70-ui-ux/close-out-85/sheet.md)).

## Done when

- Each deviation has been read on a real phone, and each reading is recorded:
  - if it is a defect, it is fixed test first;
  - if it is not a defect, it is closed with the reading as evidence.
- The touch query has a decided rule, recorded as a decision entry, and it is checked on a touchscreen laptop.
- The header's Tab order is checked in Firefox and WebKit.
- CO85-003 is fixed, or left open by an owner decision.

## Do not

- Take the close-out's open S2 records (C85-L3-001, CO85-001 and the 9 routed with them). They are
  [Slice 85.4](../completed/85.4-close-out-fixes.md)'s.
- Re-open the overhaul's stop rule or run a comb.
