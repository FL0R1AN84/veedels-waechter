# Repository instructions

## Language

- Write source code, code comments, the README, and all Markdown documentation in English.
- Keep user-facing application text in its intended language; the dashboard is in German.

## Recurring local events

- When updating annual event dates or adding recurring local events, first consult [RECURRING-EVENT-SOURCES.md](./RECURRING-EVENT-SOURCES.md).
- Verify each year's dates and venue against the current overview and, where possible, the event organizer. Do not copy previous-year dates as confirmed.
- Keep curated event data and source links in `src/data/veedel-events.ts`; `verifiedAt` records when a source was checked.
- Match event neighborhoods to `src/data/veedel-boundaries.json`. Add multiple neighborhoods only when the venue spans or borders them; existing 250 m matching handles nearby boundary locations.
- Set `endDate` for multi-day events so active events remain visible. For separate weekend dates, add separate entries rather than implying the market is open continuously.
- Keep procession route details out of the visible event description; retain source links for route information.
- Run the focused Veedel event tests and the build after changing event data or matching behavior.
