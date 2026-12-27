# PLAN-011: Windows-driven Dual-Platform Release Orchestrator (Spark Linux + Windows x64).
#
# Drives Spark (Linux/aarch64) over SSH/SCP and builds Windows (x86_64) locally
# in isolated detached git worktrees pinned to the same 40-char commit SHA,
# verifies all 8 frozen assets, uploads them to a single GitHub Release, and
# chains `scripts/publish-from-release.ps1` (Plan A) to sign & deploy.
#
# Example (Dry-Run):
#   pwsh -NoProfile -File scripts/release-dual-platform.ps1 `
#     -Product auto-todo -Tag v2.1.1 -DryRun
#
# Example (Full Dual-Platform Release + Deploy):
#   pwsh -NoProfile -File scripts/release-dual-platform.ps1 `
#     -Product auto-todo -Tag v2.1.1 -Deploy
#
# Example (Tracker-driven Single-Tag Release + Deploy):
#   pwsh -NoProfile -File scripts/release-dual-platform.ps1 `
#     -Product auto-todo -UseTracker -CutTag -Deploy

[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Product,
    [string]$Tag = "",
    [string]$ConfigPath = "D:/autostack/release-host-config.json",
    [string[]]$Platforms = @(),
    [switch]$DryRun,
    [switch]$Deploy,
    [switch]$UseTracker,
    [switch]$CutTag,
    [switch]$AllowTrackerCommitDrift,
    [switch]$NoUpdateReleaseTracker,
    [switch]$SkipSparkBuild,
    [switch]$SkipWindowsBuild,
    [switch]$KeepWorktrees,
    [switch]$NoUpdateCatalogCandidate,
    [int]$ExpiresDays = 0,
    [string]$LiveIndexUrl = "https://pacs.auto-lang.cn/v1/stable/index.json",
    [string]$LivePreviewUrl = "https://pacs.auto-lang.cn/v1/preview/index.json"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$pacsRoot = Split-Path -Parent $PSScriptRoot
$libPath = Join-Path $PSScriptRoot "dual-platform-lib.mjs"
$trackerPath = Join-Path $PSScriptRoot "release-tracker.mjs"
$sparkScriptLocal = Join-Path $PSScriptRoot "spark-build-release.sh"
$approvalsPath = Join-Path $pacsRoot "catalog/approved-repositories.json"

function Invoke-Checked {
    param(
        [Parameter(Mandatory = $true)][string]$Program,
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [string]$FailureMessage = ""
    )
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        if ($FailureMessage) { throw "$FailureMessage (exit $LASTEXITCODE)" }
        throw "$Program failed with exit code $LASTEXITCODE"
    }
}

function ConvertTo-BashSingleQuote {
    param([Parameter(Mandatory = $true)][string]$Value)
    return "'" + ($Value -replace "'", "'`"'`"'") + "'"
}

function Normalize-PathSlashes {
    param([Parameter(Mandatory = $true)][string]$Path)
    return ($Path -replace "\\", "/")
}

function Get-PlatformCommitFromGit {
    param(
        [string]$RepoDir,
        [string]$TagName,
        [string]$SshHost = ""
    )
    if ($SshHost) {
        $qRepo = ConvertTo-BashSingleQuote $RepoDir
        $qTag = ConvertTo-BashSingleQuote "refs/tags/$TagName"
        $remoteCmd = "git -C $qRepo fetch --tags --force origin >/dev/null 2>&1 && git -C $qRepo rev-list -n 1 $qTag"
        $out = & ssh -n -o BatchMode=yes -o ConnectTimeout=10 $SshHost $remoteCmd 2>&1
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to fetch/resolve tag $TagName on remote host '$SshHost' ($RepoDir): $out"
        }
        return ($out | Select-Object -Last 1).ToString().Trim()
    }
    & git -C $RepoDir fetch --tags --force origin | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to fetch tags from origin in $RepoDir"
    }
    $out = & git -C $RepoDir rev-list -n 1 "refs/tags/$TagName" 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "Tag refs/tags/$TagName not found in local repo $RepoDir"
    }
    return ($out | Select-Object -Last 1).ToString().Trim()
}

function Test-OriginTagExists {
    param(
        [string]$RepoDir,
        [string]$TagName
    )
    $lines = & git -C $RepoDir ls-remote --tags origin "refs/tags/$TagName" "refs/tags/$TagName^{}" 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "git ls-remote failed in $RepoDir for tag $TagName`: $lines"
    }
    return (@($lines | Where-Object { $_.ToString().Trim().Length -gt 0 }).Count -gt 0)
}

function Get-OriginTagCommit {
    param(
        [string]$RepoDir,
        [string]$TagName
    )
    $lines = & git -C $RepoDir ls-remote --tags origin "refs/tags/$TagName" "refs/tags/$TagName^{}" 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "git ls-remote failed in $RepoDir for tag $TagName`: $lines"
    }
    $peeled = $null
    $direct = $null
    foreach ($line in $lines) {
        $s = $line.ToString().Trim()
        if ($s -match "^([0-9a-f]{40})\s+refs/tags/$([Regex]::Escape($TagName))\^\{\}$") {
            $peeled = $Matches[1]
        } elseif ($s -match "^([0-9a-f]{40})\s+refs/tags/$([Regex]::Escape($TagName))$") {
            $direct = $Matches[1]
        }
    }
    if ($peeled) { return $peeled }
    if ($direct) { return $direct }
    throw "Tag $TagName not found on origin remote of $RepoDir"
}

function Test-PrivateKeyAcl {
    param([string]$KeyPath)
    if (-not (Test-Path -LiteralPath $KeyPath -PathType Leaf)) {
        return [ordered]@{ exists = $false; safe = $false; detail = "missing file: $KeyPath" }
    }
    if ($IsWindows -or $env:OS -eq "Windows_NT") {
        $acl = Get-Acl -LiteralPath $KeyPath
        $bad = @($acl.Access | Where-Object {
            $_.AccessControlType -eq "Allow" -and
            ($_.IdentityReference.Value -match "^(Everyone|BUILTIN\\Users|NT AUTHORITY\\Authenticated Users)$")
        })
        if ($bad.Count -gt 0) {
            return [ordered]@{
                exists = $true
                safe = $false
                detail = "overly permissive ACL grants access to: $(($bad | ForEach-Object { $_.IdentityReference.Value }) -join ', ')"
            }
        }
    }
    return [ordered]@{ exists = $true; safe = $true; detail = "ok" }
}

function Test-GithubAuthAvailable {
    $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
    if ($ghCmd) {
        & gh auth status 2>&1 | Out-Null
        if ($LASTEXITCODE -eq 0) {
            return [ordered]@{ available = $true; method = "gh" }
        }
    }
    if ($env:GH_TOKEN -or $env:GITHUB_TOKEN) {
        return [ordered]@{ available = $true; method = "env-token" }
    }
    $credOut = "protocol=https`nhost=github.com`n`n" | & git credential fill 2>$null
    if ($LASTEXITCODE -eq 0 -and ($credOut -match "^password=\S+")) {
        return [ordered]@{ available = $true; method = "git-credential" }
    }
    return [ordered]@{ available = $false; method = "none" }
}

$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
$sshOptions = @("-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "-o", "ServerAliveInterval=30")

Push-Location $pacsRoot
try {
    if ($UseTracker -and [string]::IsNullOrWhiteSpace($Tag)) {
        $trackerRaw = & node $trackerPath show --product $Product --json
        if ($LASTEXITCODE -ne 0) { throw "Failed to read release tracker for '$Product'" }
        $Tag = (($trackerRaw -join "`n") | ConvertFrom-Json).tag
    }
    if ([string]::IsNullOrWhiteSpace($Tag)) {
        throw "Either -Tag or -UseTracker must be specified"
    }
    $safeTag = $Tag -replace "[^A-Za-z0-9._-]", "_"
    $safeProduct = $Product -replace "[^A-Za-z0-9._-]", "_"

    Write-Host "================================================================="
    Write-Host "PLAN-011 Dual-Platform Release: $Product @ $Tag (DryRun=$($DryRun.IsPresent), Deploy=$($Deploy.IsPresent), UseTracker=$($UseTracker.IsPresent), CutTag=$($CutTag.IsPresent))"
    Write-Host "================================================================="

    # --- Phase 0: Pre-flight gates ---
    Write-Host "[Phase 0] Validating host config, approvals, credentials, SSH, and commit parity..."
    $requestedPlatforms = @($Platforms | ForEach-Object { $_ -split "," } | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    $valArgs = @($libPath, "validate-config", "--config", $ConfigPath)
    if ($requestedPlatforms.Count -gt 0) {
        $valArgs += @("--platforms", ($requestedPlatforms -join ","))
    }
    $cfgRaw = & node @valArgs
    if ($LASTEXITCODE -ne 0) { throw "Host config validation failed" }
    $cfg = ($cfgRaw -join "`n") | ConvertFrom-Json

    if (-not (Test-Path -LiteralPath $approvalsPath)) {
        throw "Approved repositories file missing: $approvalsPath"
    }
    $approvals = Get-Content -LiteralPath $approvalsPath -Raw | ConvertFrom-Json
    $repoUrlProp = $approvals.PSObject.Properties[$Product]
    if (-not $repoUrlProp) {
        throw "Product '$Product' is not approved in catalog/approved-repositories.json"
    }
    $repoUrl = $repoUrlProp.Value.ToString()
    if ($repoUrl -notmatch "^https://github\.com/([^/]+/[^/]+)$") {
        throw "Invalid GitHub repository URL in approved-repositories.json for '$Product': $repoUrl"
    }
    $repoSlug = $Matches[1]

    $ghAuth = Test-GithubAuthAvailable
    if (-not $ghAuth.available) {
        if ($DryRun) {
            Write-Warning "GitHub Release auth not detected (no gh login, GH_TOKEN, or git credential). Continuing because -DryRun is set."
        } else {
            throw "GitHub Release authentication unavailable. Run 'gh auth login', set GH_TOKEN, or configure git credentials."
        }
    } else {
        Write-Host "  GitHub auth ready via: $($ghAuth.method)"
    }

    $keyCheck = Test-PrivateKeyAcl -KeyPath $cfg.private_key_path
    if (-not $keyCheck.exists -or -not $keyCheck.safe) {
        if ($DryRun) {
            Write-Warning "Signing key check: $($keyCheck.detail). Continuing because -DryRun is set."
        } else {
            throw "Signing key preflight failed: $($keyCheck.detail)"
        }
    } else {
        Write-Host "  Signing key ACL verified: $($cfg.private_key_path)"
    }

    $localRepoDir = Join-Path $cfg.windows_autostack_root $Product
    if (-not (Test-Path -LiteralPath $localRepoDir)) {
        throw "Local Windows product checkout not found: $localRepoDir"
    }

    $activePlatIds = @($cfg.platforms | ForEach-Object { $_.id })
    $activePlatsCsv = $activePlatIds -join ","

    if ($UseTracker) {
        Write-Host "  Checking release tracker readiness ($Product @ $Tag for $activePlatsCsv)..."
        Invoke-Checked node @($trackerPath, "check", "--product", $Product, "--version", $Tag, "--platforms", $activePlatsCsv) "Release tracker readiness check failed"
    }

    if ($CutTag -and -not (Test-OriginTagExists -RepoDir $localRepoDir -TagName $Tag)) {
        if ($DryRun) {
            throw "-CutTag cannot create or push remote tag $Tag while -DryRun is set"
        }
        $dirtyLines = & git -C $localRepoDir status --porcelain 2>&1
        if ($LASTEXITCODE -ne 0) { throw "git status failed in $localRepoDir" }
        if (@($dirtyLines | Where-Object { $_.ToString().Trim().Length -gt 0 }).Count -gt 0) {
            throw "Cannot cut tag ${Tag}: local repository $localRepoDir has uncommitted changes"
        }
        $localHead = (& git -C $localRepoDir rev-parse HEAD).ToString().Trim()
        if ($UseTracker) {
            $cutCheckArgs = @($trackerPath, "check", "--product", $Product, "--version", $Tag, "--platforms", $activePlatsCsv, "--commit", $localHead)
            if ($AllowTrackerCommitDrift) { $cutCheckArgs += "--allow-commit-drift" }
            Invoke-Checked node $cutCheckArgs "Release tracker commit check failed before cutting tag $Tag"
        }
        $existingLocalTag = & git -C $localRepoDir rev-parse -q --verify "refs/tags/$Tag" 2>$null
        if ($LASTEXITCODE -eq 0 -and $existingLocalTag) {
            $existingTagCommit = (& git -C $localRepoDir rev-list -n 1 "refs/tags/$Tag").ToString().Trim()
            if ($existingTagCommit -ne $localHead) {
                throw "Local tag $Tag already exists at $existingTagCommit (expected HEAD $localHead)"
            }
        } else {
            Write-Host "  Cutting annotated tag $Tag at $localHead in $localRepoDir..."
            Invoke-Checked git @("-C", $localRepoDir, "tag", "-a", $Tag, "-m", "$Product $Tag") "Failed to create tag $Tag"
        }
        Write-Host "  Pushing tag $Tag to origin..."
        Invoke-Checked git @("-C", $localRepoDir, "push", "origin", "refs/tags/$Tag") "Failed to push tag $Tag to origin"
    }

    $originCommit = Get-OriginTagCommit -RepoDir $localRepoDir -TagName $Tag
    $windowsCommit = Get-PlatformCommitFromGit -RepoDir $localRepoDir -TagName $Tag

    $remoteCommitArgs = @()
    foreach ($plat in $cfg.platforms) {
        if ($plat.mode -eq "ssh") {
            if ($SkipSparkBuild -and $plat.id -eq "linux-aarch64") {
                Write-Host "  Skipping SSH connectivity/tag probe for $($plat.id) (-SkipSparkBuild)"
                continue
            }
            Write-Host "  Checking SSH connectivity to $($plat.ssh_host) ($($plat.id))..."
            & ssh -n @sshOptions $plat.ssh_host "true"
            if ($LASTEXITCODE -ne 0) {
                throw "SSH connectivity check failed for host '$($plat.ssh_host)'"
            }
            $remoteRepoDir = "$($plat.autostack_root.TrimEnd('/'))/$Product"
            $rCommit = Get-PlatformCommitFromGit -RepoDir $remoteRepoDir -TagName $Tag -SshHost $plat.ssh_host
            $remoteCommitArgs += @("--remote", "$($plat.id)=$rCommit")
        }
    }

    $commitArgs = @($libPath, "assert-commits", "--tag", $Tag, "--origin", $originCommit, "--windows", $windowsCommit) + $remoteCommitArgs
    $commitRes = & node @commitArgs
    if ($LASTEXITCODE -ne 0) { throw "Commit parity gate failed" }
    $expectedCommit = (($commitRes -join "`n") | ConvertFrom-Json).commit
    Write-Host "  Commit parity verified: $Tag -> $expectedCommit"

    if ($UseTracker) {
        $postCheckArgs = @($trackerPath, "check", "--product", $Product, "--version", $Tag, "--platforms", $activePlatsCsv, "--commit", $expectedCommit)
        if ($AllowTrackerCommitDrift) { $postCheckArgs += "--allow-commit-drift" }
        Invoke-Checked node $postCheckArgs "Release tracker commit check failed against $Tag ($expectedCommit)"
    }

    $stagingDir = Join-Path (Join-Path $cfg.windows_staging_root $safeProduct) $safeTag
    New-Item -ItemType Directory -Force -Path $stagingDir | Out-Null

    $platformResults = @()
    $allUploadPaths = @()
    $lfSparkScriptTemp = $null

    try {
        foreach ($plat in $cfg.platforms) {
            $platDir = Join-Path $stagingDir $plat.id
            $platStart = [System.Diagnostics.Stopwatch]::StartNew()

            if ($plat.mode -eq "ssh") {
                $skipThis = ($SkipSparkBuild -and $plat.id -eq "linux-aarch64")
                if (-not $skipThis) {
                    # --- Phase 1: Remote SSH Build ---
                    Write-Host "[Phase 1] Triggering remote build on $($plat.ssh_host) for $($plat.id)..."
                    if (-not $lfSparkScriptTemp) {
                        $lfSparkScriptTemp = [System.IO.Path]::GetTempFileName()
                        $rawSh = [System.IO.File]::ReadAllText($sparkScriptLocal)
                        $lfSh = $rawSh -replace "`r`n", "`n"
                        [System.IO.File]::WriteAllBytes($lfSparkScriptTemp, [System.Text.UTF8Encoding]::new($false).GetBytes($lfSh))
                    }
                    $remoteBinDir = "$($plat.release_out_root.TrimEnd('/'))/_bin"
                    $remoteScriptPath = "$remoteBinDir/spark-build-release.sh"
                    $remoteOutDir = "$($plat.release_out_root.TrimEnd('/'))/$safeProduct/$safeTag/$($plat.id)"

                    Invoke-Checked ssh (@("-n") + $sshOptions + @($plat.ssh_host, "mkdir -p $(ConvertTo-BashSingleQuote $remoteBinDir)")) "Remote mkdir failed"
                    Invoke-Checked scp ($sshOptions + @($lfSparkScriptTemp, "$($plat.ssh_host):$remoteScriptPath")) "SCP upload of spark-build-release.sh failed"

                    $keepFlag = if ($KeepWorktrees) { " --keep-worktree" } else { "" }
                    $remoteBuildCmd = @(
                        "bash", (ConvertTo-BashSingleQuote $remoteScriptPath),
                        "--product", (ConvertTo-BashSingleQuote $Product),
                        "--tag", (ConvertTo-BashSingleQuote $Tag),
                        "--expected-commit", (ConvertTo-BashSingleQuote $expectedCommit),
                        "--autostack-root", (ConvertTo-BashSingleQuote $plat.autostack_root),
                        "--prep-dir", (ConvertTo-BashSingleQuote $plat.prep_dir),
                        "--worktree-root", (ConvertTo-BashSingleQuote $plat.worktree_root),
                        "--output-dir", (ConvertTo-BashSingleQuote $remoteOutDir),
                        "--os", (ConvertTo-BashSingleQuote $plat.os),
                        "--arch", (ConvertTo-BashSingleQuote $plat.arch),
                        "--skip-fetch"
                    ) -join " "
                    $remoteBuildCmd += $keepFlag

                    Invoke-Checked ssh (@("-n") + $sshOptions + @($plat.ssh_host, $remoteBuildCmd)) "Remote build failed for $($plat.id)"

                    # --- Phase 2: SCP pull & SHA-256 verification ---
                    Write-Host "[Phase 2] Pulling $($plat.id) artifacts via SCP to $platDir..."
                    if (Test-Path -LiteralPath $platDir) {
                        Remove-Item -LiteralPath $platDir -Recurse -Force
                    }
                    New-Item -ItemType Directory -Force -Path $platDir | Out-Null

                    Invoke-Checked scp ($sshOptions + @("$($plat.ssh_host):$remoteOutDir/*.zip", "$($plat.ssh_host):$remoteOutDir/*.zip.sha256", "$($plat.ssh_host):$remoteOutDir/*.zip.filemap.json", "$($plat.ssh_host):$remoteOutDir/*.zip.artifact.json", $platDir)) "SCP pull failed for $($plat.id)"
                } else {
                    Write-Host "[Phase 1/2] Skipping remote build/pull for $($plat.id) (-SkipSparkBuild); verifying staged dir..."
                }

                $verifiedRaw = & node $libPath verify-staged `
                    --dir $platDir --product $Product --tag $Tag `
                    --commit $expectedCommit --os $plat.os --arch $plat.arch
                if ($LASTEXITCODE -ne 0) { throw "Staged verification failed for $($plat.id)" }
                $verified = ($verifiedRaw -join "`n") | ConvertFrom-Json
                Write-Host "  Verified $($plat.id): $($verified.zipName) ($($verified.bytes) B, sha256=$($verified.sha256))"
                $allUploadPaths += $verified.assetPaths
                $platformResults += [ordered]@{
                    platform = $plat.id
                    os = $plat.os
                    arch = $plat.arch
                    mode = $plat.mode
                    skipped_build = $skipThis
                    zip = $verified.zipName
                    bytes = $verified.bytes
                    sha256 = $verified.sha256
                    entrypoint = $verified.entrypoint
                    elapsed_ms = $platStart.ElapsedMilliseconds
                }
            } else {
                # --- Phase 3: Local Windows Isolated Build ---
                $skipThis = [bool]$SkipWindowsBuild
                if (-not $skipThis) {
                    Write-Host "[Phase 3] Building local Windows platform ($($plat.id)) in isolated worktree..."
                    $winPrepDir = $cfg.windows_prep_dir
                    $winPackager = Join-Path $winPrepDir "build-packager/pacs-packager.exe"
                    if (-not (Test-Path -LiteralPath $winPackager)) {
                        Write-Host "  Preparing Windows A2R payload tools under $winPrepDir..."
                        $autoExe = Join-Path $cfg.windows_autostack_root "auto-man/target/debug/auto.exe"
                        if (Test-Path -LiteralPath $autoExe) { $env:PACS_AUTO_EXE = $autoExe }
                        Invoke-Checked node @((Join-Path $pacsRoot "scripts/prepare-payload-tools.mjs"), "--out", $winPrepDir) "prepare-payload-tools.mjs failed"
                    }

                    $wtDir = Join-Path $cfg.windows_worktree_root "$safeProduct-$safeTag"
                    $tempUnpack = $null
                    New-Item -ItemType Directory -Force -Path $cfg.windows_worktree_root | Out-Null
                    if (Test-Path -LiteralPath $wtDir) {
                        & git -C $localRepoDir worktree remove --force $wtDir 2>$null | Out-Null
                        if (Test-Path -LiteralPath $wtDir) { Remove-Item -LiteralPath $wtDir -Recurse -Force }
                        & git -C $localRepoDir worktree prune 2>$null | Out-Null
                    }

                    try {
                        Invoke-Checked git @("-C", $localRepoDir, "worktree", "add", "--detach", $wtDir, "refs/tags/$Tag") "Failed to create Windows detached worktree"
                        $wtHead = (& git -C $wtDir rev-parse HEAD).ToString().Trim()
                        if ($wtHead -ne $expectedCommit) {
                            throw "Windows worktree HEAD mismatch: expected $expectedCommit, got $wtHead"
                        }

                        if (Test-Path -LiteralPath $platDir) {
                            Remove-Item -LiteralPath $platDir -Recurse -Force
                        }
                        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $platDir) | Out-Null

                        $buildHookPs1 = Join-Path $wtDir "scripts/build-release.ps1"
                        $buildInputsMjs = Join-Path $wtDir "scripts/build-portable-inputs.mjs"
                        $pkgPortableMjs = Join-Path $wtDir "scripts/package-portable.mjs"

                        $env:PACS_PACKAGER = $winPackager
                        $prevAutoUiTool = $env:AUTO_UI_TOOL_BIN
                        $prevCargoTarget = $env:CARGO_TARGET_DIR
                        if ($cfg.PSObject.Properties["windows_auto_ui_tool"] -and $cfg.windows_auto_ui_tool) {
                            $env:AUTO_UI_TOOL_BIN = $cfg.windows_auto_ui_tool
                        }
                        if ($cfg.PSObject.Properties["windows_cargo_target_dir"] -and $cfg.windows_cargo_target_dir) {
                            $env:CARGO_TARGET_DIR = $cfg.windows_cargo_target_dir
                        }
                        try {
                            if (Test-Path -LiteralPath $buildHookPs1) {
                                New-Item -ItemType Directory -Force -Path $platDir | Out-Null
                                Invoke-Checked pwsh @("-NoProfile", "-File", $buildHookPs1, "--tag", $Tag, "--commit", $expectedCommit, "--output-dir", $platDir, "--packager", $winPackager, "--pacs-root", $pacsRoot, "--os", $plat.os, "--arch", $plat.arch) "Product build-release.ps1 failed"
                            } else {
                                if (-not (Test-Path -LiteralPath $pkgPortableMjs)) {
                                    throw "Windows worktree missing scripts/build-release.ps1 and scripts/package-portable.mjs: $wtDir"
                                }
                                Push-Location $wtDir
                                try {
                                    if (Test-Path -LiteralPath $buildInputsMjs) {
                                        $buildInputsArgs = @($buildInputsMjs, "--autostack-root", $cfg.windows_autostack_root, "--skip-backend")
                                        if ($env:CARGO_TARGET_DIR -and (Test-Path -LiteralPath (Join-Path $wtDir "launcher/Cargo.toml"))) {
                                            $savedTarget = $env:CARGO_TARGET_DIR
                                            $env:CARGO_TARGET_DIR = $null
                                            try {
                                                Invoke-Checked cargo @("build", "--release", "--manifest-path", (Join-Path $wtDir "launcher/Cargo.toml")) "Launcher release build failed"
                                            } finally {
                                                $env:CARGO_TARGET_DIR = $savedTarget
                                            }
                                            $buildInputsArgs += "--skip-launcher"
                                        }
                                        Invoke-Checked node $buildInputsArgs "build-portable-inputs.mjs (gen/vue) failed"
                                        $genCargoToml = Join-Path $wtDir "rust-workspace/Cargo.toml"
                                        if (Test-Path -LiteralPath $genCargoToml) {
                                            $winRootFwd = (Normalize-PathSlashes $cfg.windows_autostack_root).TrimEnd("/")
                                            $origToml = [System.IO.File]::ReadAllText($genCargoToml)
                                            $fixedToml = [Regex]::Replace($origToml, 'path\s*=\s*"[^"]*?[\\/]\.wt[\\/][^\\/]+[\\/](auto-[^"]+)"', {
                                                param($m)
                                                $relRest = Normalize-PathSlashes $m.Groups[1].Value
                                                return "path = `"$winRootFwd/$relRest`""
                                            })
                                            if ($fixedToml -ne $origToml) {
                                                [System.IO.File]::WriteAllText($genCargoToml, $fixedToml, [System.Text.UTF8Encoding]::new($false))
                                                Write-Host "  Normalized .wt/<group>/auto-* dependency paths in rust-workspace/Cargo.toml -> $winRootFwd"
                                            }
                                        }
                                        Invoke-Checked node @($buildInputsMjs, "--autostack-root", $cfg.windows_autostack_root, "--skip-gen", "--skip-launcher", "--skip-vue") "build-portable-inputs.mjs (backend) failed"
                                    }
                                    Invoke-Checked node @($pkgPortableMjs, "--output-dir", $platDir, "--commit", $expectedCommit, "--tag", $Tag, "--os", $plat.os, "--arch", $plat.arch, "--packager", $winPackager, "--pacs-root", $pacsRoot) "package-portable.mjs failed"
                                } finally {
                                    Pop-Location
                                }
                            }
                        } finally {
                            $env:AUTO_UI_TOOL_BIN = $prevAutoUiTool
                            $env:CARGO_TARGET_DIR = $prevCargoTarget
                        }

                        $verifiedRaw = & node $libPath verify-staged `
                            --dir $platDir --product $Product --tag $Tag `
                            --commit $expectedCommit --os $plat.os --arch $plat.arch
                        if ($LASTEXITCODE -ne 0) { throw "Staged verification failed for $($plat.id)" }
                        $verified = ($verifiedRaw -join "`n") | ConvertFrom-Json

                        $tempUnpack = Join-Path ([System.IO.Path]::GetTempPath()) "autopacs-selfcheck-$([guid]::NewGuid().ToString('N'))"
                        Expand-Archive -LiteralPath $verified.zipPath -DestinationPath $tempUnpack -Force
                        $entryFull = Join-Path $tempUnpack $verified.entrypoint
                        if (-not (Test-Path -LiteralPath $entryFull)) {
                            throw "Unpacked Windows entrypoint missing: $entryFull"
                        }
                        Write-Host "  Running Windows self-check: $entryFull --self-check"
                        Invoke-Checked $entryFull @("--self-check") "Windows --self-check failed"
                    } finally {
                        if ($tempUnpack -and (Test-Path -LiteralPath $tempUnpack)) {
                            Remove-Item -LiteralPath $tempUnpack -Recurse -Force -ErrorAction SilentlyContinue
                        }
                        if (-not $KeepWorktrees -and (Test-Path -LiteralPath $wtDir)) {
                            & git -C $localRepoDir worktree remove --force $wtDir 2>$null | Out-Null
                            if (Test-Path -LiteralPath $wtDir) {
                                Remove-Item -LiteralPath $wtDir -Recurse -Force -ErrorAction SilentlyContinue
                            }
                            & git -C $localRepoDir worktree prune 2>$null | Out-Null
                        }
                    }
                } else {
                    Write-Host "[Phase 3] Skipping local Windows build (-SkipWindowsBuild); verifying staged dir..."
                    $verifiedRaw = & node $libPath verify-staged `
                        --dir $platDir --product $Product --tag $Tag `
                        --commit $expectedCommit --os $plat.os --arch $plat.arch
                    if ($LASTEXITCODE -ne 0) { throw "Staged verification failed for $($plat.id)" }
                    $verified = ($verifiedRaw -join "`n") | ConvertFrom-Json
                }

                Write-Host "  Verified $($plat.id): $($verified.zipName) ($($verified.bytes) B, sha256=$($verified.sha256))"
                $allUploadPaths += $verified.assetPaths
                $platformResults += [ordered]@{
                    platform = $plat.id
                    os = $plat.os
                    arch = $plat.arch
                    mode = $plat.mode
                    skipped_build = $skipThis
                    zip = $verified.zipName
                    bytes = $verified.bytes
                    sha256 = $verified.sha256
                    entrypoint = $verified.entrypoint
                    elapsed_ms = $platStart.ElapsedMilliseconds
                }
            }
        }

        $receiptPath = Join-Path $stagingDir "release-receipt.json"
        $receipt = [ordered]@{
            schema = "auto-pacs-dual-release-receipt/1"
            mode = if ($DryRun) { "dry-run" } elseif ($Deploy) { "deploy" } else { "sign-only" }
            product = $Product
            repo = $repoSlug
            tag = $Tag
            source_commit = $expectedCommit
            staging_dir = $stagingDir
            platforms = $platformResults
            uploaded_assets_count = 0
            published = $false
            deployed = $false
            total_elapsed_ms = $stopwatch.ElapsedMilliseconds
            created_at = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        }
        $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $receiptPath -Encoding UTF8

        if ($DryRun) {
            Write-Host "================================================================="
            Write-Host "[DryRun] All platforms built, verified, and self-checked!"
            Write-Host "[DryRun] Staging dir: $stagingDir"
            Write-Host "[DryRun] Receipt:     $receiptPath"
            Write-Host "[DryRun] Stopping before GitHub Release upload and signing."
            Write-Host "================================================================="
            return
        }

        # --- Phase 4: Unified GitHub Release upload ---
        Write-Host "[Phase 4] Uploading $($allUploadPaths.Count) assets to GitHub Release $repoSlug@$Tag..."
        if ($ghAuth.method -eq "gh") {
            & gh release view $Tag --repo $repoSlug *> $null
            if ($LASTEXITCODE -ne 0) {
                Invoke-Checked gh @("release", "create", $Tag, "--repo", $repoSlug, "--title", "$Product $Tag", "--generate-notes") "gh release create failed"
            }
            $upArgs = @("release", "upload", $Tag) + $allUploadPaths + @("--repo", $repoSlug, "--clobber")
            Invoke-Checked gh $upArgs "gh release upload failed"
        } else {
            $upArgs = @($libPath, "upload-release", "--repo", $repoSlug, "--tag", $Tag, "--title", "$Product $Tag") + $allUploadPaths
            Invoke-Checked node $upArgs "GitHub REST API release upload failed"
        }
        $receipt.uploaded_assets_count = $allUploadPaths.Count

        # --- Phase 5 & 6: Plan A signing, optional website deploy, public readback ---
        Write-Host "[Phase 5] Invoking scripts/publish-from-release.ps1 (Plan A)..."
        $winIndexer = Join-Path $cfg.windows_prep_dir "build-indexer/pacs-indexer.exe"
        if (-not (Test-Path -LiteralPath $winIndexer)) {
            throw "pacs-indexer.exe not found at $winIndexer"
        }
        $publishScratch = Join-Path $stagingDir "publish-scratch"
        $pubArgs = @(
            "-NoProfile", "-File", (Join-Path $PSScriptRoot "publish-from-release.ps1"),
            "-Product", $Product,
            "-Tag", $Tag,
            "-Indexer", $winIndexer,
            "-KeyId", $cfg.key_id,
            "-PrivateKey", $cfg.private_key_path,
            "-PublicKey", $cfg.public_key_path,
            "-LiveIndexUrl", $LiveIndexUrl,
            "-LivePreviewUrl", $LivePreviewUrl,
            "-ScratchDir", $publishScratch
        )
        if ($ExpiresDays -gt 0) { $pubArgs += @("-ExpiresDays", "$ExpiresDays") }
        if (-not $NoUpdateCatalogCandidate) { $pubArgs += "-UpdateCatalogCandidate" }
        if ($Deploy) {
            $pubArgs += "-Deploy"
        } else {
            $pubArgs += "-BuildWebsite"
        }
        $prevPhase5AutoUiTool = $env:AUTO_UI_TOOL_BIN
        if ($cfg.PSObject.Properties["windows_auto_ui_tool"] -and $cfg.windows_auto_ui_tool) {
            $env:AUTO_UI_TOOL_BIN = $cfg.windows_auto_ui_tool
        }
        try {
            Invoke-Checked pwsh $pubArgs "publish-from-release.ps1 failed"
        } finally {
            $env:AUTO_UI_TOOL_BIN = $prevPhase5AutoUiTool
        }

        $signedIndexPath = Join-Path $publishScratch "signed-index.json"
        if (Test-Path -LiteralPath $signedIndexPath) {
            $receipt.published = $true
        }
        $receipt.deployed = [bool]$Deploy
        $receipt.total_elapsed_ms = $stopwatch.ElapsedMilliseconds
        $receipt | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $receiptPath -Encoding UTF8

        $trackerFile = Join-Path $pacsRoot "catalog/releases/$Product.at"
        $trackerUpdated = $false
        if ($Deploy -and -not $NoUpdateReleaseTracker -and ((Test-Path -LiteralPath $trackerFile) -or $UseTracker)) {
            Write-Host "[Phase 6] Marking release tracker done: true ($Product @ $Tag)..."
            Invoke-Checked node @($trackerPath, "mark-done", "--product", $Product, "--version", $Tag, "--platforms", $activePlatsCsv, "--commit", $expectedCommit) "Failed to mark release tracker done"
            $trackerUpdated = $true
        }

        Write-Host "================================================================="
        Write-Host "[Phase 6] Release complete! Receipt: $receiptPath"
        if (-not $NoUpdateCatalogCandidate) {
            Write-Host "Next: review and commit updated catalog/stable-candidate.json"
        }
        if ($trackerUpdated) {
            Write-Host "Next: review and commit updated catalog/releases/$Product.at"
        }
        Write-Host "================================================================="
    } finally {
        if ($lfSparkScriptTemp -and (Test-Path -LiteralPath $lfSparkScriptTemp)) {
            Remove-Item -LiteralPath $lfSparkScriptTemp -Force -ErrorAction SilentlyContinue
        }
    }
} finally {
    Pop-Location
}
