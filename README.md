# Custom Kanban

Custom Kanban is my fork of [mgmeyers's obsidian-kanban](https://github.com/mgmeyers/obsidian-kanban), adapted to fit my personal workflow in Obsidian. It adds card progress indicators, task counts from linked notes, and note pinning in the file explorer to Markdown-backed Kanban boards.

Go to **Settings → Custom Kanban → Custom settings** to configure the added features. You can turn task progress, note pinning, and Windows taskbar alerts on or off there. I also changed some defaults to suit my preferences. For example, list titles hide card counts by default, and new cards are added at the top using `Prepend (compact)`. You can change these defaults in the settings.

## AI prompts in the desktop editor

Choose Claude Code, Codex, or OpenCode under **Settings → Custom Kanban → Custom settings → Note terminal → AI provider**. Install and authenticate the selected CLI and make sure its command is on Obsidian’s `PATH`.

In a Markdown note or Kanban card, press **Ctrl+G** to open the prompt at the cursor. Press **Enter** to send, **Shift+Enter** for a new line, or **Esc** to close the prompt or stop generation. Text already inserted stays in the editor.

Under **Note terminal → Editor connection**, select **CLI** or **OpenAI-compatible API**. Each CLI and the API connection have their own model and reasoning effort settings. Empty CLI fields use the tool’s defaults. For API access, enter a model ID and the full Chat Completions endpoint. If the server requires a bearer token, enter the name of an environment variable available to Obsidian, such as `OPENAI_API_KEY`. **Test connection** sends a short prompt with the current settings. Each editor prompt starts an independent request.

## Run commands from a note on Windows

The note terminal uses the same **AI provider** selection. Open a Markdown note or Kanban board and use **Run command in note folder** in the command palette. The file explorer context menu shows the selected provider directly when it is the only configured command. Add or edit shell commands under **Settings → Custom Kanban → Custom settings → Note terminal → Note folder commands**.

Under **Note terminal → Terminal launch**, choose **Windows PowerShell** (default) or **Command Prompt (CMD)**. Choose PowerShell for UNC network paths.

In the same row, leave the executable field blank to use the system default. Choose **Windows Terminal** to use `wt.exe`, or use the folder button to select a different `.exe`. For a custom terminal, set **Terminal arguments** to match how that application starts a child command. Use `{command}` for the shell launch and optional `{cwd}` for the quoted note folder. For example, the Windows Terminal preset uses `new-tab {command}`. [Windows Terminal command-line arguments](https://learn.microsoft.com/en-us/windows/terminal/command-line-arguments)

Selecting `pwsh.exe`, `powershell.exe`, or `cmd.exe` runs that shell directly in the note folder. The selected executable takes precedence over the shell dropdown.

## Installation

Download the plugin files from [GitHub Releases](https://github.com/leeyounho/obsidian-kanban/releases). On Windows, extract `Kanban-local-windows.zip` and run `Install-Kanban.cmd`. To install manually, copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/obsidian-custom-kanban/` in your vault, then enable **Custom Kanban** in Obsidian's Community plugins settings.

For help using Kanban boards, see the [original Kanban documentation](https://publish.obsidian.md/kanban/).
