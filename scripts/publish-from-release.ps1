# Plan A One-Command Signing & Deployment Orchestrator (Windows signing host).
#
# Pulls all platform `*.artifact.json` assets from a GitHub Release, merges them
# onto the live verified `stable/index.json`, signs the next sequence with the
# local Ed25519 private key (verifying every Release ZIP over HTTPS), and
# optionally builds + deploys the AutoPacs catalog website.
#
# Example (Dry-Run preview):
#   pwsh -NoProfile -File scripts/publish-from-release.ps1 `
#     -Product auto-todo -Tag v2.1.0 -DryRun
#
# Example (Sign + Build + Deploy + Verify):
#   pwsh -NoProfile -File scripts/publish-from-release.ps1 `
#     -Product auto-todo -Tag v2.1.0 `
#     -Indexer D:\autostack\plan-artifacts\payload-prep\build-indexer\pacs-indexer.exe `
#     -PrivateKey D:\autostack\keys\official-20261223.pem `
#     -Deploy

[CmdletBinding()]
param(
    [string]$Product,
    [string]$Repo,
    [Parameter(Mandatory = $true)][string]$Tag,
    [string]$Indexer = $env:PACS_INDEXER,
    [string]$KeyId = "official-20261223",
    [string]$PrivateKey,
    [string]$PublicKey = "catalog/official-public-key.pem",
    [string]$Approvals = "catalog/approved-repositories.json",
    [string]$LiveIndexUrl = "https://pacs.auto-lang.cn/v1/stable/index.json",
    [string]$LivePreviewUrl = "https://pacs.auto-lang.cn/v1/preview/index.json",
    [string]$ScratchDir,
    [int]$ExpiresDays = 0,
    [switch]$UpdateCatalogCandidate,
    [switch]$BuildWebsite,
    [switch]$Deploy,
    [switch]$DryRun
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
    if (-not $Product -and -not $Repo) {
        throw "Specify -Product <id> or -Repo <owner/name>."
    }
    if (-not $ScratchDir) {
        $stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd-HHmmss")
        $ScratchDir = Join-Path ([System.IO.Path]::GetTempPath()) "autopacs-release-$stamp"
    }
    New-Item -ItemType Directory -Force -Path $ScratchDir | Out-Null

    $liveStable = Join-Path $ScratchDir "live-stable.json"
    $livePreview = Join-Path $ScratchDir "live-preview.json"
    $mergedCandidate = Join-Path $ScratchDir "candidate.json"
    $signedIndex = Join-Path $ScratchDir "signed-index.json"

    Write-Host "[1/5] Fetching current live stable & preview snapshots..."
    Invoke-WebRequest -Uri $LiveIndexUrl -OutFile $liveStable
    Invoke-WebRequest -Uri $LivePreviewUrl -OutFile $livePreview
    Copy-Item -LiteralPath $liveStable -Destination $signedIndex -Force

    Write-Host "[2/5] Collecting multi-platform artifacts from GitHub Release ($Tag)..."
    $collectArgs = @(
        "scripts/collect-release.mjs",
        "--tag", $Tag,
        "--approvals", $Approvals,
        "--baseline-file", $liveStable,
        "--key-id", $KeyId,
        "--public-key", $PublicKey,
        "--out", $mergedCandidate
    )
    if ($Product) { $collectArgs += @("--product", $Product) }
    if ($Repo) { $collectArgs += @("--repo", $Repo) }
    if ($ExpiresDays -gt 0) { $collectArgs += @("--expires-days", "$ExpiresDays") }

    & node @collectArgs
    if ($LASTEXITCODE -ne 0) { throw "collect-release.mjs failed ($LASTEXITCODE)" }

    if ($DryRun) {
        Write-Host "[DryRun] Merged candidate written to: $mergedCandidate"
        Write-Host "[DryRun] Stopping before signing/deployment."
        return
    }

    if (-not $Indexer -or -not (Test-Path -LiteralPath $Indexer)) {
        throw "Missing -Indexer (or PACS_INDEXER) path to pacs-indexer.exe"
    }
    if (-not $PrivateKey -or -not (Test-Path -LiteralPath $PrivateKey)) {
        throw "Missing -PrivateKey path to $KeyId PEM file"
    }

    Write-Host "[3/5] Running A2R indexer, downloading & verifying all Release ZIPs, and signing..."
    & node scripts/publish-index.mjs publish `
        --indexer $Indexer `
        --candidate $mergedCandidate `
        --approvals $Approvals `
        --output $signedIndex `
        --key-id $KeyId `
        --private-key $PrivateKey `
        --public-key $PublicKey
    if ($LASTEXITCODE -ne 0) { throw "publish-index.mjs publish failed ($LASTEXITCODE)" }

    if ($UpdateCatalogCandidate) {
        Copy-Item -LiteralPath $mergedCandidate -Destination (Join-Path $repoRoot "catalog/stable-candidate.json") -Force
        Write-Host "Updated catalog/stable-candidate.json (remember to commit & push)."
    }

    if ($BuildWebsite -or $Deploy) {
        $siteRoot = Join-Path $ScratchDir "site"
        Write-Host "[4/5] Building AutoPacs catalog website..."
        $buildOut = & pwsh -NoProfile -File scripts/build-website.ps1 `
            -IndexFile $signedIndex `
            -PreviewIndexFile $livePreview `
            -Candidate $mergedCandidate `
            -ArtifactRoot $siteRoot
        if ($LASTEXITCODE -ne 0) { throw "build-website.ps1 failed ($LASTEXITCODE)" }
        $buildOut | ForEach-Object { Write-Host $_ }

        if ($Deploy) {
            $distDir = $null
            foreach ($line in $buildOut) {
                if ($line.ToString() -match "^AutoPacs distribution:\s*(.+)$") {
                    $distDir = $Matches[1].Trim()
                }
            }
            if (-not $distDir) {
                $fallback = Join-Path $siteRoot "dist"
                if (Test-Path -LiteralPath $fallback) {
                    $distDir = $fallback
                } else {
                    throw "Could not determine built dist directory from build-website.ps1 output"
                }
            }
            Write-Host "[5/5] Atomically deploying website ($distDir) and verifying public readback..."
            & pwsh -NoProfile -File scripts/deploy-website.ps1 -DistDir $distDir
            if ($LASTEXITCODE -ne 0) { throw "deploy-website.ps1 failed ($LASTEXITCODE)" }

            & node scripts/publish-index.mjs verify `
                --url $LiveIndexUrl `
                --key-id $KeyId `
                --public-key $PublicKey
            if ($LASTEXITCODE -ne 0) { throw "public verify failed ($LASTEXITCODE)" }
        }
    }

    Write-Host "Done. Signed index: $signedIndex"
}
finally {
    Pop-Location
}
