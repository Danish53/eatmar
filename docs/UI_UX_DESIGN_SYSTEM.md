# UI/UX design system

Token baseline from src/styles/global.css and existing feature styles. Preserve the light canvas and deep-purple navigation, with compact layouts and existing logo assets.

| Token | Current value or pattern |
|---|---|
| Typeface | Inter Variable, Segoe UI, system-ui fallback |
| Main text / muted | #28252c / #625e68 |
| Canvas / surface | #f7f7fa / white cards |
| Primary / sidebar / hover | #270746 / #270746 / #401669 |
| Accent / focus | #6b36a1 / #9761d1 |
| Subtle, hover, accent surfaces | #f7f8fa, #f6f3f8, #f1e8f8 |
| Borders | #e7e4ea panel, #ddd9e3 field |
| Density | Table text .9rem, metadata .8rem. Typical control gaps 6–12 px; existing dashboard panels use 13 px padding and 12 px gaps |
| Radius and depth | Reuse 6–8 px controls and compact cards, subtle existing panel shadows, stronger native dialog backdrop and elevation |
| Shell breakpoints | Existing 820 px navigation collapse and 600 px compact rules |

## Component guidelines

| Component | Guidelines |
|---|---|
| Page header | One title, concise purpose, relevant primary action. Keep breadcrumb and account controls |
| Buttons | Existing primary, secondary and text styles. Icon-only actions need accessible names and focus outline. Confirm destructive changes with consequence and reason |
| Inputs | Labeled, aligned, inline errors. Read-only identifiers use the existing muted fill and lock. Required and optional state must remain clear |
| Tables | Compact aligned cells, scoped headers, meaningful empty CTA, matching skeleton and retryable errors. Native horizontal scroll inside container, accessible actions, no whole-page overflow |
| Badges | Reuse semantic existing colors. Include visible labels so status is readable without color. Display delivery and FTA independent of each other |
| Cards and charts | Small KPI cards, visible chart labels and accessible values. Identify fixture metrics explicitly |
| Modal | Reuse native dialog, restrained blur, focus return and Escape behavior. Prevent duplicate submit and keep destructive reason visible |
| Feedback | Success announced politely, errors announce actionable text. No success on a request that failed or is still in flight |
| Responsive | Wrap toolbars, support horizontal table scroll, use mobile dropdowns for long detail tabs, and make dialogs fit the viewport |

Test at 390 px, 820 px and a wide desktop viewport. Check keyboard navigation, visible focus, screen-reader names, zoom, reduced motion, contrast and mobile table scrolling. Use long tenant names and errors, as well as empty results, to test layout. Maintain an intentional visual hierarchy through density, spacing and typography.
