# Accessibility

Target: **WCAG 2.2 AA**. Verified automatically with `@axe-core/playwright` (zero violations of any severity) in `tests/e2e/a11y.spec.ts`, on desktop and a 360 px mobile viewport, and manually in both light and dark themes.

## What we do

| Area            | Implementation                                                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Structure       | `header`, `main`, `footer` landmarks; one `h1`; a skip link to the form                                                                                                    |
| Forms           | Every field has a visible `<label>`; errors are linked with `aria-describedby` and announced; the notes field shows a live character count                                 |
| Live updates    | The agent log is `aria-live="polite"`; the Agent room sets `aria-busy` while the crew works                                                                                |
| Focus           | Focus moves to the results heading when the plan is ready; 3 px pen-red focus rings with offset on every control                                                           |
| Keyboard        | Results use the WAI-ARIA tabs pattern with arrow-key navigation; every action is a real `<button>`                                                                         |
| Colour          | Contrast of at least 4.5:1 for all text in both themes (ratios documented in `src/styles/tokens.css`); status is never shown by colour alone, every stamp has a text label |
| Motion          | `prefers-reduced-motion` disables the pulse and press animations                                                                                                           |
| Zoom and reflow | No horizontal overflow at 360 px or at 200% zoom (tested)                                                                                                                  |
| Themes          | Light and dark follow the system setting; the toggle has an `aria-label` that names the theme it switches to                                                               |

## Checked states

1. Empty form
2. Agent room while the crew is running (`aria-busy="true"`)
3. Full results, including the argument view and checklist persistence
4. A shared `#plan=` link that fills the form and runs automatically
5. 200% zoom at 640 × 360

Run them with `npm run e2e`.
