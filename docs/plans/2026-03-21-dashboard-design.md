# Data Visualization Dashboard Design

## Goal

Add per-ticket inline visualizations and a cross-ticket analytics page so users can see the shape of a ticket at a glance and spot patterns across all cached briefs.

## Per-Ticket Dashboard

Three rows embedded in BriefContent between the header and summary, labeled "INTELLIGENCE SUMMARY":

**Row 1: Activity Timeline** — Full-width horizontal chart. Each source gets a colored row with dots at event timestamps. Shows temporal distribution of activity across sources.

**Row 2: Risk Heatmap + Source Radar** — Side by side. Heatmap shows colored blocks for contradictions/risks by severity. Radar is a donut chart showing chunk proportion per source with brand colors.

**Row 3: Stats Strip** — Monospace counts: decisions, open questions, blockers, people, timeline events. Quantitative snapshot.

All rendered as pure inline SVG, no charting library. Data comes from the existing PipelineResult prop.

## Analytics Page (`/analytics`)

Three panels for cross-ticket analysis. Data loaded from cached briefs via listBriefs + getBrief.

**Panel 1: Ticket Health Table** — Full-width sortable table. Columns: ticket ID (clickable), compiled timestamp, source dots, contradiction count (severity-colored badges), open questions, blockers. Default sort by recency.

**Panel 2: People Heatmap** — Rows = people, columns = tickets. Cell intensity = activity level. Shows who's spread across tickets. Only shows people appearing in 2+ briefs.

**Panel 3: Source Coverage** — Stacked horizontal bars per ticket showing source mix by chunk count. Single-source tickets are immediately obvious.

Panels 2 and 3 sit side-by-side below the table.

## Tech

- Per-ticket: hand-rolled SVG components (small, custom)
- Analytics page: Recharts for heatmap and stacked bars
- No backend changes — reads existing cached brief data
- New route `/analytics`, added to CommandPalette and ActionBar

## File Structure

```
src/components/dashboard/
  BriefDashboard.tsx      # Wrapper for per-ticket viz (3 rows)
  ActivityTimeline.tsx     # Row 1: source lanes + event dots
  RiskHeatmap.tsx          # Row 2 left: severity blocks
  SourceRadar.tsx          # Row 2 right: donut chart
  StatsStrip.tsx           # Row 3: counts
src/components/
  AnalyticsPage.tsx        # Cross-ticket analytics route
  HealthTable.tsx          # Sortable brief table
  PeopleHeatmap.tsx        # People x tickets grid
  SourceCoverage.tsx       # Stacked source bars
```
