<#
.SYNOPSIS
    Sync this repo into the local Foundry as the dev build, <id>-dev.

.DESCRIPTION
    Mirrors the runtime files into <DataPath>\Data\modules\<id>-dev and writes a module.json with id
    "<id>-dev", title "DEV RNG", pack label "DEV Macros" and version "X.Y.Z-dev.N". X.Y.Z is the
    version in the repo's module.json. N counts up from the installed dev build while X.Y.Z stays the
    same; -Build sets it. manifest and download are dropped so Foundry never offers to replace the dev
    build with a release. The installed copy of the shared folder helper uses "OutMods DEV" folders.

    Foundry holds compendium packs open, so packs\ is copied on first install, and afterwards only
    with -Packs (stop Foundry first).

    Reload the browser to pick up changes. A new module folder needs a Foundry restart into a world.
#>
[CmdletBinding()]
param(
    [string] $DataPath = 'H:\fvtt-data',
    [int]    $Build = 0,
    [switch] $Packs
)
$ErrorActionPreference = 'Stop'

$repo     = Split-Path $PSScriptRoot -Parent
$manifest = Get-Content (Join-Path $repo 'module.json') -Raw | ConvertFrom-Json -AsHashtable
$devId    = "$($manifest.id)-dev"
$base     = $manifest.version -replace '-.*$', ''
$modules  = Join-Path $DataPath 'Data\modules'
$dest     = Join-Path $modules $devId
$utf8     = [Text.UTF8Encoding]::new($false)

if (-not (Test-Path $modules)) { throw "No modules folder at $modules" }

if ($Build -le 0) {
    $Build = 1
    $installed = Join-Path $dest 'module.json'
    if (Test-Path $installed) {
        $old = (Get-Content $installed -Raw | ConvertFrom-Json).version
        if ($old -match "^$([regex]::Escape($base))-dev\.(\d+)$") { $Build = [int]$Matches[1] + 1 }
    }
}

# Mirror runtime files. robocopy exit codes below 8 mean success.
$null = New-Item -ItemType Directory -Force $dest
$excludeDirs  = '.git', '.claude', 'src', 'docs', 'tools', 'node_modules', 'media', 'packs'
$excludeFiles = '.*', '*.zip', 'module.json'
robocopy $repo $dest /MIR /NJH /NJS /NP /NDL /NFL /XD @excludeDirs /XF @excludeFiles | Out-Host
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }
$global:LASTEXITCODE = 0

$packsDest = Join-Path $dest 'packs'
if ($Packs -or -not (Test-Path $packsDest)) {
    robocopy (Join-Path $repo 'packs') $packsDest /MIR /NJH /NJS /NP /NDL /NFL /XF LOCK LOG LOG.old | Out-Host
    if ($LASTEXITCODE -ge 8) { throw "robocopy of packs failed with exit code $LASTEXITCODE" }
    $global:LASTEXITCODE = 0
}

# Dev folders sit apart from the released modules' shared folders.
$helper = Join-Path $dest 'scripts\lib\outrider-mods.js'
$text = [IO.File]::ReadAllText($helper).
    Replace('SHARED_ROOT_NAME = "Outrider''s Mods"', 'SHARED_ROOT_NAME = "OutMods DEV"').
    Replace('"outridersMods', '"outridersMDev')
[IO.File]::WriteAllText($helper, $text, $utf8)

$manifest.id      = $devId
$manifest.title   = 'DEV RNG'
$manifest.version = "$base-dev.$Build"
foreach ($pack in $manifest.packs) { $pack.label = "DEV $($pack.label)" }
$manifest.Remove('manifest')
$manifest.Remove('download')
[IO.File]::WriteAllText((Join-Path $dest 'module.json'), ($manifest | ConvertTo-Json -Depth 20) + "`n", $utf8)

Write-Host "Synced $devId $($manifest.version) to $dest"
