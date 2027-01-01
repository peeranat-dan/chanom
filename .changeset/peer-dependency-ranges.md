---
'@chanom/env': patch
'@chanom/vite-config': patch
---

Publish caret ranges for peer dependencies (`vite`, `vitest` and `rollup-plugin-visualizer`) instead of exact versions, so other compatible releases no longer trigger an unmet peer warning.
