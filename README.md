# Custom Kanban

Custom Kanban is my fork of [mgmeyers's obsidian-kanban](https://github.com/mgmeyers/obsidian-kanban), adapted to fit my personal workflow in Obsidian. It adds card progress indicators, task counts from linked notes, and note pinning in the file explorer to Markdown-backed Kanban boards.

Go to **Settings → Custom Kanban → Custom settings** to configure the added features. You can turn task progress, note pinning, and Windows taskbar alerts on or off there. I also changed some defaults to suit my preferences. For example, list titles hide card counts by default, and new cards are added at the top using `Prepend (compact)`. You can change these defaults in the settings.

## Run commands from a note on Windows

Open a Markdown note or Kanban board and select **Run command in note folder** from the command palette or the file explorer context menu. Claude Code, Codex, and OpenCode are included. Add or edit entries under **Settings → Custom Kanban → Custom settings → Note terminal → Note folder commands**. Enter a display name and a command as you would type it in the selected shell. Install the CLI you want to use and make sure its command is on your Windows `PATH`.

Under **Note terminal → Terminal launch**, choose **Windows PowerShell** (default) or **Command Prompt (CMD)**. Choose PowerShell for UNC network paths.

In the same row, leave the executable field blank to use the system default. Choose **Windows Terminal** to use `wt.exe`, or use the folder button to select a different `.exe`. For a custom terminal, set **Terminal arguments** to match how that application starts a child command. Use `{command}` for the shell launch and optional `{cwd}` for the quoted note folder. For example, the Windows Terminal preset uses `new-tab {command}`. [Windows Terminal command-line arguments](https://learn.microsoft.com/en-us/windows/terminal/command-line-arguments)

Selecting `pwsh.exe`, `powershell.exe`, or `cmd.exe` runs that shell directly in the note folder. The selected executable takes precedence over the shell dropdown.

## Installation

Download the plugin files from [GitHub Releases](https://github.com/leeyounho/obsidian-kanban/releases). On Windows, extract `Kanban-local-windows.zip` and run `Install-Kanban.cmd`. To install manually, copy `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/obsidian-custom-kanban/` in your vault, then enable **Custom Kanban** in Obsidian's Community plugins settings.

For help using Kanban boards, see the [original Kanban documentation](https://publish.obsidian.md/kanban/).
