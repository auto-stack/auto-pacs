[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $ArtifactRoot,
    [string] $IndexFile,
    [string] $PreviewIndexFile,
    [string] $StableIndexUrl = 'https://pacs.auto-lang.cn/v1/stable/index.json',
    [string] $PreviewIndexUrl = 'https://pacs.auto-lang.cn/v1/preview/index.json',
    [string] $AutoExe = 'auto',
    [string] $AutoUiTool
)

$ErrorActionPreference = 'Stop'
$build = Join-Path ([IO.Path]::GetFullPath($ArtifactRoot)) ("auto-pacs-" + [guid]::NewGuid())
$project = Join-Path $build 'website'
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
if ($previewIndex) {
    & node (Join-Path $PSScriptRoot 'finalize-website.mjs') $dist $index $previewIndex
} else {
    & node (Join-Path $PSScriptRoot 'finalize-website.mjs') $dist $index
}
if ($LASTEXITCODE -ne 0) { throw 'Could not assemble or reconcile the AutoPacs pages' }
Write-Output "AutoPacs distribution: $dist"
