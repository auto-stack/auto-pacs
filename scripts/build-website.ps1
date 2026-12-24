[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $ArtifactRoot,
    [string] $IndexFile,
    [string] $PreviewIndexFile,
    [string] $StableIndexUrl = 'https://pacs.auto-lang.cn/v1/stable/index.json',
    [string] $PreviewIndexUrl = 'https://pacs.auto-lang.cn/v1/preview/index.json',
    [string] $AutoExe = 'auto',
    [string] $AutoUiTool,
    [string] $PublicKey,
    [string] $Trust,
    [string] $Candidate
)

$ErrorActionPreference = 'Stop'
$build = Join-Path ([IO.Path]::GetFullPath($ArtifactRoot)) ("auto-pacs-" + [guid]::NewGuid())
$index = Join-Path $build 'stable-index.json'
$previewIndex = $null
New-Item -ItemType Directory -Path $build -Force | Out-Null

if ($IndexFile) {
    Copy-Item -LiteralPath $IndexFile -Destination $index
} else {
    Invoke-WebRequest -Uri $StableIndexUrl -TimeoutSec 45 -OutFile $index
}

if ($PreviewIndexFile) {
    $previewIndex = Join-Path $build 'preview-index.json'
    Copy-Item -LiteralPath $PreviewIndexFile -Destination $previewIndex
} elseif ($PreviewIndexUrl) {
    $previewIndex = Join-Path $build 'preview-index.json'
    Invoke-WebRequest -Uri $PreviewIndexUrl -TimeoutSec 45 -OutFile $previewIndex
}

$anchorArgs = @()
if ($PublicKey) { $anchorArgs += @('--public-key', $PublicKey) }
if ($Trust) { $anchorArgs += @('--trust', $Trust) }
if ($Candidate) { $anchorArgs += @('--candidate', $Candidate) }

$prepareArgs = @((Join-Path $PSScriptRoot 'prepare-website.mjs'), '--all', $build, $index) + $anchorArgs
& node @prepareArgs
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the AutoPacs website projects' }

$manifestPath = Join-Path $build 'sites.json'
$prepared = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json

if ($AutoUiTool) { $env:AUTO_UI_TOOL_BIN = (Resolve-Path -LiteralPath $AutoUiTool).Path }
foreach ($site in $prepared.sites) {
    Push-Location -LiteralPath $site.project
    try {
        & $AutoExe build --render vue
        if ($LASTEXITCODE -ne 0) { throw "AutoUI Vue build failed for $($site.id)" }
    } finally {
        Pop-Location
    }
    $html = Join-Path $site.dist 'index.html'
    if (!(Test-Path -LiteralPath $html -PathType Leaf)) { throw "Missing build output: $html" }
}

$dist = Join-Path $build 'dist'
$finalizeArgs = @((Join-Path $PSScriptRoot 'finalize-website.mjs'), '--sites', $manifestPath, $dist, $index)
if ($previewIndex) { $finalizeArgs += $previewIndex }
$finalizeArgs += $anchorArgs
& node @finalizeArgs
if ($LASTEXITCODE -ne 0) { throw 'Could not assemble or reconcile the AutoPacs pages' }
Write-Output "AutoPacs distribution: $dist"
