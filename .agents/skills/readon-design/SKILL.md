---
name: readon-design
description: Design, implement and review ReadOn reading flows, responsive app screens and accessible interactive components.
---

# ReadOn interface

1. Identify the reader’s next action and the state that enables it. Inspect the existing route, server action, tests and components in src/components/ui. Keep the active book first. Use a short verb and format for the primary action. Keep destructive actions visually secondary and confirm consequences.
2. Use semantic colors from src/app/globals.css, Lucide icons, rounded surfaces, compact muted metadata and clear heading levels. Give primary controls at least 44px of height. Wrap long titles and action groups before shrinking text.
3. Show confirmed progress by edition. Never add percentages, equate navigation with reading, or credit a streak on setup. Show success only after persistence. Keep notes optional and nudges explicit. Allow skipping each optional step. Preserve input on failure.
4. Start with a single column at 320px. Keep mobile navigation clear of controls and safe areas. At desktop widths preserve sidebar and header, constrain line length and align related controls. Support both themes.
5. Use native controls, visible focus, named progress bars and live status or alert regions. Trap and restore focus for dialogs. Prefer short opacity or transform transitions. Respect reduced motion and avoid layout shifts.
6. Exercise empty, loading, success, failure and disabled states. Check keyboard order, long names, zoom, phone and desktop widths. Run targeted Vitest tests then pnpm verify. Record any manual checks still outstanding.
