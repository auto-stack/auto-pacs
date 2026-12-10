[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $ArtifactRoot,
    [string] $IndexFile,
    [string] $AutoExe = 'auto',
    [string] $AutoUiTool
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$build = Join-Path ([IO.Path]::GetFullPath($ArtifactRoot)) ("auto-pacs-" + [guid]::NewGuid())
$project = Join-Path $build 'website'
$index = Join-Path $build 'index.json'
New-Item -ItemType Directory -Path $build -Force | Out-Null

if ($IndexFile) {
    Copy-Item -LiteralPath $IndexFile -Destination $index
} else {
    $preview = Get-Content -Raw -LiteralPath (Join-Path $repo 'website/preview.json') | ConvertFrom-Json
    Invoke-WebRequest -Uri $preview.index_url -TimeoutSec 45 -OutFile $index
}
& node (Join-Path $PSScriptRoot 'prepare-website.mjs') $project $index
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the AutoPacs website' }

if ($AutoUiTool) { $env:AUTO_UI_TOOL_BIN = (Resolve-Path -LiteralPath $AutoUiTool).Path }
Push-Location -LiteralPath $project
try {
    & $AutoExe build --render vue
    if ($LASTEXITCODE -ne 0) { throw 'AutoUI Vue build failed' }
} finally {
    Pop-Location
}

$dist = Join-Path $project 'gen/front/vue/dist'
$html = Join-Path $dist 'index.html'
if (!(Test-Path -LiteralPath $html -PathType Leaf)) { throw "Missing build output: $html" }
$previewDir = Join-Path $dist 'v1/preview'
New-Item -ItemType Directory -Path $previewDir -Force | Out-Null
Copy-Item -LiteralPath $index -Destination (Join-Path $previewDir 'index.json')
Write-Output "AutoPacs distribution: $dist"
