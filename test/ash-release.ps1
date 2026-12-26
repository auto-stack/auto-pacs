param(
    [ValidateSet("Local", "Baseline", "Published")]
    [string]$Mode = "Local",
    [string]$Core = $env:PACS_CORE_BIN,
    [string]$AutoEditZip,
    [string]$AutoEditArtifact,
    [string]$AutoScapeZip,
    [string]$AutoExplorerZip,
    [string]$AutoExplorerArtifact,
    [string]$AshZip,
    [string]$AshArtifact,
    [string]$ScapeCandidate,
    [string]$Trust,
    [string]$StableIndexUrl = 'https://pacs.auto-lang.cn/v1/stable/index.json',
    [string]$PreviewIndexUrl = 'https://pacs.auto-lang.cn/v1/preview/index.json',
    [string]$SiteBaseUrl = 'https://pacs.auto-lang.cn',
    [string]$EvidenceDir,
    [string]$Baseline,
    [string]$Candidate,
    [string]$SignedSnapshot,
    [string]$ReviewedArtifact,
    [string]$PublicKey,
    [string]$KeyId
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot 'support\ash-release-runner.mjs'

if (-not $Core) {
    $candidates = @(
        (Join-Path $repoRoot '..\auto-man\target\debug\auto.exe'),
        (Join-Path $repoRoot '..\auto-man\target\debug\deps\auto.exe'),
        'D:\autostack\auto-man\target\debug\auto.exe',
        'D:\autostack\auto-man\target\debug\deps\auto.exe'
    ) | Where-Object { $_ -and (Test-Path $_) }
    $Core = $candidates | Select-Object -First 1
}

$node = if ($env:NODE_BIN) { $env:NODE_BIN } else { (Get-Command node -ErrorAction Stop).Source }

if ($Mode -eq 'Local') {
    $artifactRoot = @(
        (Join-Path $repoRoot '..\plan-artifacts'),
        (Join-Path $repoRoot '..\..\..\plan-artifacts'),
        'D:\autostack\plan-artifacts'
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
    if (-not $AutoEditZip) {
        $AutoEditZip = Join-Path $artifactRoot 'plan-007\auto-pacs\t04\inputs\auto-edit-0.5.1-windows-x86_64-ed7b47844e54.zip'
    }
    if (-not $AutoEditArtifact) {
        $AutoEditArtifact = Join-Path $artifactRoot 'plan-007\auto-pacs\t04\inputs\auto-edit-artifact.json'
    }
    if (-not $AutoScapeZip) {
        $AutoScapeZip = Join-Path $artifactRoot 'plan-007\auto-pacs\t04\inputs\autoscape-0.1.0-0169b30b9444.zip'
    }
    if (-not $AutoExplorerZip) {
        $AutoExplorerZip = Join-Path $artifactRoot 'plan-007\auto-pacs\t03\candidate-0.1.0\auto-explorer-0.1.0-windows-x86_64-cd90b282695e.zip'
    }
    if (-not $AutoExplorerArtifact) {
        $AutoExplorerArtifact = Join-Path $artifactRoot 'plan-007\auto-pacs\t03\candidate-0.1.0\artifact.json'
    }
    if (-not $AshArtifact) {
        $AshArtifact = Join-Path $artifactRoot 'plan-008\auto-pacs\t02\bundle\artifact.json'
    }
    if (-not $AshZip) {
        $bundleDir = Join-Path $artifactRoot 'plan-008\auto-pacs\t02\bundle'
        $found = Get-ChildItem -LiteralPath $bundleDir -Filter 'ash-0.5.2-windows-x86_64-*.zip' -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($found) { $AshZip = $found.FullName }
    }
    if (-not $ScapeCandidate) {
        $ScapeCandidate = Join-Path $repoRoot 'catalog\stable-candidate.json'
    }
    if (-not $EvidenceDir) {
        $EvidenceDir = Join-Path ([IO.Path]::GetTempPath()) 'ash-release-rehearsal'
    }
    foreach ($pair in @(
        @('Core', $Core), @('AutoEditZip', $AutoEditZip), @('AutoEditArtifact', $AutoEditArtifact),
        @('AutoScapeZip', $AutoScapeZip), @('AutoExplorerZip', $AutoExplorerZip),
        @('AutoExplorerArtifact', $AutoExplorerArtifact), @('AshZip', $AshZip),
        @('AshArtifact', $AshArtifact), @('ScapeCandidate', $ScapeCandidate)
    )) {
        if (-not $pair[1] -or -not (Test-Path -LiteralPath $pair[1])) {
            [Console]::Error.WriteLine("ash-release Local failed: missing $($pair[0]): $($pair[1])")
            exit 2
        }
    }
    & $node $runner local --core $Core --autoedit-zip $AutoEditZip --autoedit-artifact $AutoEditArtifact --autoscape-zip $AutoScapeZip --explorer-zip $AutoExplorerZip --explorer-artifact $AutoExplorerArtifact --ash-zip $AshZip --ash-artifact $AshArtifact --scape-candidate $ScapeCandidate --evidence $EvidenceDir
    exit $LASTEXITCODE
}

if ($Mode -eq 'Baseline') {
    if (-not $PublicKey) { $PublicKey = Join-Path $repoRoot 'catalog\official-public-key.pem' }
    if (-not $KeyId) {
        $trustPath = Join-Path $repoRoot 'catalog\stable-trust.json'
        if (Test-Path -LiteralPath $trustPath) {
            $KeyId = (Get-Content -LiteralPath $trustPath -Raw | ConvertFrom-Json).key_id
        }
    }
    if (-not $EvidenceDir) { $EvidenceDir = Join-Path ([IO.Path]::GetTempPath()) 'ash-release-rehearsal' }
    $required = @{ baseline = $Baseline; candidate = $Candidate; 'signed-snapshot' = $SignedSnapshot; 'public-key' = $PublicKey; 'key-id' = $KeyId; 'reviewed-artifact' = $ReviewedArtifact }
    foreach ($name in $required.Keys) {
        if (-not $required[$name] -or ($name -ne 'key-id' -and -not (Test-Path -LiteralPath $required[$name]))) {
            [Console]::Error.WriteLine("ash-release Baseline failed: missing -$name")
            exit 2
        }
    }
    & $node $runner baseline --baseline $Baseline --candidate $Candidate --signed-snapshot $SignedSnapshot --public-key $PublicKey --key-id $KeyId --reviewed-artifact $ReviewedArtifact --evidence $EvidenceDir
    exit $LASTEXITCODE
}

if ($Mode -eq 'Published') {
    if (-not $PublicKey) { $PublicKey = Join-Path $repoRoot 'catalog\official-public-key.pem' }
    if (-not $Trust) { $Trust = Join-Path $repoRoot 'catalog\stable-trust.json' }
    if (-not $Candidate) { $Candidate = Join-Path $repoRoot 'catalog\stable-candidate.json' }
    if (-not $KeyId) {
        if (Test-Path -LiteralPath $Trust) { $KeyId = (Get-Content -LiteralPath $Trust -Raw | ConvertFrom-Json).key_id }
    }
    if (-not $EvidenceDir) { $EvidenceDir = Join-Path ([IO.Path]::GetTempPath()) 'ash-release-rehearsal' }
    foreach ($pair in @(@('Core', $Core), @('PublicKey', $PublicKey), @('Trust', $Trust), @('Candidate', $Candidate))) {
        if (-not $pair[1] -or -not (Test-Path -LiteralPath $pair[1])) {
            [Console]::Error.WriteLine("ash-release Published failed: missing $($pair[0])")
            exit 2
        }
    }
    if (-not $KeyId) { [Console]::Error.WriteLine('ash-release Published failed: missing -KeyId'); exit 2 }
    & $node $runner published --core $Core --public-key $PublicKey --trust $Trust --key-id $KeyId --candidate $Candidate --stable-index-url $StableIndexUrl --preview-index-url $PreviewIndexUrl --site-base-url $SiteBaseUrl --evidence $EvidenceDir
    exit $LASTEXITCODE
}
