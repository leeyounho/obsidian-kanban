# Custom Kanban

Custom Kanban is my fork of [mgmeyers's obsidian-kanban](https://github.com/mgmeyers/obsidian-kanban), adapted to fit my personal workflow in Obsidian. It adds card progress indicators, task counts from linked notes, and note pinning in the file explorer to Markdown-backed Kanban boards.

Go to **Settings → Custom Kanban → Custom settings** to configure the added features. You can turn task progress, note pinning, and Windows taskbar alerts on or off there. I also changed some defaults to suit my preferences. For example, list titles hide card counts by default, and new cards are added at the top using `Prepend (compact)`. You can change these defaults in the settings.

In a card or a regular Markdown note, type `@` to pick a date or `@@` to pick a time. Start at the beginning of a line or after a space. Notes use the plugin's global settings. Cards use the board's overrides.

In Live Preview and Reading view, notes display Kanban dates and times with your configured formatting and colors. In Live Preview, click a date or time to edit its Markdown, or move the cursor into the tag. Daily-note links still open the linked note. Source mode and code blocks show the original text.

When task progress is enabled, the count includes tasks on the card and in its linked note. The schedule beside the count comes only from unfinished tasks in the linked note. Use Kanban tags on the checkbox line, for example `- [ ] Review @{2026-12-29} @@{15:00}`. Plain dates, emoji dates, comments and inline code are ignored.

Kanban shows the date closest to today, preferring the upcoming date in a tie. On a line with several dates, each date starts a new group of times. A time before the first date belongs to that date. A time by itself counts as today's schedule and displays only the time. The board's date colors and display formats apply.

## AI prompts in the desktop editor

Under **Custom settings → Editor AI prompt → Editor connection**, select **OpenAI-compatible API** or **Ollama API**. OpenAI-compatible connections use the Chat Completions URL and the API key in `OPENAI_API_KEY` by default. For Ollama, the default endpoint is `http://localhost:11434/api/chat`; leave the key environment variable blank for a local server.

Choose **Test connection** to list models, then select a model and test again to verify chat. For example, select an installed Gemma 4 model from your Ollama server. Each API format retains its own endpoint, credentials environment variable name, and model selection.

In a Markdown note or Kanban card, press **Ctrl+G** to open the prompt at the cursor. Press **Enter** to send, **Shift+Enter** for a new line, or **Esc** to close the prompt or stop generation. Text already inserted stays in the editor.

## Installation

Download the plugin files from [GitHub Releases](https://github.com/leeyounho/obsidian-kanban/releases). On Windows, extract `Kanban-local-windows.zip` and run `Install-Kanban.cmd`. To install manually, copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/obsidian-custom-kanban/` in your vault, then enable **Custom Kanban** in Obsidian's Community plugins settings.

For help using Kanban boards, see the [original Kanban documentation](https://publish.obsidian.md/kanban/).

## Update Kanban-local-windows.zip
```
npm run build
if ($LASTEXITCODE -ne 0) { throw '빌드 실패' }

$files = @('Install-Kanban.cmd', 'Install-Kanban.ps1', 'main.js', 'manifest.json', 'styles.css')
Compress-Archive -LiteralPath $files -DestinationPath 'Kanban-local-windows.zip' -Force
```
