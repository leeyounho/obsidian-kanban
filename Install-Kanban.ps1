$ErrorActionPreference = 'Stop'
try {
    $files = @('main.js', 'manifest.json', 'styles.css') | ForEach-Object {
        (Get-Item -LiteralPath (Join-Path $PSScriptRoot $_)).FullName
    }
    $config = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $env:APPDATA 'obsidian\obsidian.json') | ConvertFrom-Json
    $vaults = @($config.vaults.PSObject.Properties.Value.path | Where-Object {
        $_ -and (Test-Path -LiteralPath (Join-Path $_ '.obsidian') -PathType Container)
    } | Sort-Object -Unique)
    if (!$vaults.Count) { throw 'No registered vault with a .obsidian folder was found.' }

    $index = 0
    if ($vaults.Count -gt 1) {
        for ($i = 0; $i -lt $vaults.Count; $i++) {
            Write-Host ("[{0}] {1}" -f ($i + 1), $vaults[$i])
        }
        $choice = Read-Host 'Enter the vault number'
        if (![int]::TryParse($choice, [ref]$index) -or $index -lt 1 -or $index -gt $vaults.Count) {
            throw 'Invalid vault number. No files were copied.'
        }
        $index--
    }

    $destination = Join-Path $vaults[$index] '.obsidian\plugins\obsidian-custom-kanban'
    [void][IO.Directory]::CreateDirectory($destination)
    Copy-Item -LiteralPath $files -Destination $destination -Force
    Write-Host "Installed custom kanban in $destination"
    Write-Host 'Restart Obsidian, disable the previous Kanban plugin, then enable custom kanban under Settings > Community plugins.'
} catch {
    Write-Host "Installation failed: $_"
    exit 1
}
