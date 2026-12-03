# Repository Guidelines

## Project Structure

Custom Kanban is an Obsidian plugin written in TypeScript with Preact. `src/main.ts` handles plugin startup and Obsidian events. `src/StateManager.ts` manages board state, and `src/parsers/` reads and writes Markdown boards. Board UI lives in `src/components/`, drag and drop in `src/dnd/`, and styles in `src/styles.less`. Settings live in `src/Settings.ts` and `src/settings/`. Translations live in `src/lang/locale/`. User guides and screenshots live in `docs/` and `docs/Assets/`.

## Build and Development

- `npm install` installs dependencies.
- `npm run dev` starts esbuild in watch mode and rebuilds when source files change.
- `npm run build` produces the release bundles `main.js` and `styles.css`. For local testing, copy them and `manifest.json` into a test vault's `.obsidian/plugins/obsidian-custom-kanban/` directory and reload the plugin.
- `npm run typecheck` checks TypeScript without generating files. `npm run lint` checks TypeScript and TSX with ESLint. `npm run prettier` formats the source tree.

## Coding Style

Follow the Prettier configuration. Use two spaces, LF line endings, single quotes in TypeScript, double quotes in JSX, and semicolons. Use PascalCase for Preact components and camelCase for functions and variables. Add settings for new features under **Custom settings** in `SettingsManager.constructUI`, honoring the feature's platform and board scope. Use the project's translation helper for user-facing strings.

## Testing

The repository has no automated test suite or coverage target. Run the type check and production build, then verify the affected workflow in an Obsidian test vault. For changes to persisted boards or settings, reopen a board and check that existing data and overrides still work. For Windows-specific features, verify them on Windows.
 
## Commits and Pull Requests

Use short, imperative commit subjects, such as `Add per-card background colors`. In pull requests, describe the change, provide reproduction or verification steps, and link related issues when available. Include screenshots or a short recording for visible UI changes.
