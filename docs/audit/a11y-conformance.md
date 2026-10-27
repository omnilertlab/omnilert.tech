# Accessibility Conformance Report (WCAG 2.2 AA) ([AUD-DLV-2], [AUD-A11-9])

- **Standard**: WCAG 2.2 Level AA conformance across all public and admin surfaces.
- **Automated Axe Testing**: Automated scans via `@axe-core/playwright` assert zero critical or serious issues.
- **Keyboard Navigation**: Skip links to main content on every page, visible focus ring on all focusable controls (`ring-2 ring-accent`), keyboard-accessible modal dialogs and drawers with Escape key dismissal.
- **Color Contrast**: Normal text meets >= 4.5:1 contrast against canvas; large text and UI borders meet >= 3:1 contrast.
- **Multimodal Indicators**: Status and health badges use icons and text labels in addition to color.
