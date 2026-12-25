[CmdletBinding()]
param(
    [string]$InputDir,
    [string]$Metadata,
    [Parameter(Mandatory = $true)][string]$OutputDir,
    [switch]$VerifyOnly,
    [string]$ProductsFile,
    [string]$ApprovalsFile,
    [string]$Packager
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$instanceFlags = [System.Reflection.BindingFlags]'Public,NonPublic,Instance'
$script:crcProperty = [System.IO.Compression.ZipArchiveEntry].GetProperty('Crc32', $instanceFlags)
$crcHelperType = [System.IO.Compression.ZipArchive].Assembly.GetType('System.IO.Compression.Crc32Helper')
$script:crcUpdateMethod = $crcHelperType.GetMethod('UpdateCrc32', [System.Reflection.BindingFlags]'Static,Public,NonPublic', $null, [type[]]@([uint32], [byte[]], [int], [int]), $null)

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $ProductsFile) { $ProductsFile = Join-Path $repoRoot 'catalog/products.json' }
if (-not $ApprovalsFile) { $ApprovalsFile = Join-Path $repoRoot 'catalog/approved-repositories.json' }
if (-not $Packager) { $Packager = $env:PACS_PACKAGER }

$script:keepStageOnError = $false
$stageRoot = $null
$fault = $env:PACS_PACKAGE_FAULT

function Write-Utf8([string]$Path, [string]$Content) {
    [System.IO.File]::WriteAllText($Path, $Content, $script:utf8NoBom)
}

function Read-Utf8([string]$Path, [string]$Label) {
    if (-not [System.IO.File]::Exists($Path)) {
        throw "${Label} file does not exist: $Path"
    }
    return [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
}

function Invoke-Packager([string[]]$Arguments, [string]$Stage) {
    $output = & $script:packagerExe @Arguments 2>&1
    $text = ($output | ForEach-Object { [string]$_ }) -join "`n"
    if ($text.Trim() -ne 'value:0') {
        $detail = ($text -replace '(?s)\s*value:\d+\s*$', '').Trim()
        throw "${Stage} failed: $detail"
    }
}

function Get-StreamDigest([System.IO.Stream]$Stream) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $buffer = [byte[]]::new(65536)
        [int64]$total = 0
        [uint32]$crc = 0
        while ($true) {
            $read = $Stream.Read($buffer, 0, $buffer.Length)
            if ($read -le 0) { break }
            $null = $sha.TransformBlock($buffer, 0, $read, $buffer, 0)
            $crc = [uint32]$script:crcUpdateMethod.Invoke($null, @([uint32]$crc, $buffer, 0, $read))
            $total += $read
        }
        $null = $sha.TransformFinalBlock([byte[]]::new(0), 0, 0)
        $hex = ([System.BitConverter]::ToString($sha.Hash)).Replace('-', '').ToLowerInvariant()
        return @{ bytes = $total; sha256 = $hex; crc32 = $crc }
    } finally {
        $sha.Dispose()
    }
}

function Get-FileDigest([string]$Path) {
    $stream = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
    try { return Get-StreamDigest $stream } finally { $stream.Dispose() }
}

function Test-SameOrChild([string]$Child, [string]$Parent) {
    $c = [System.IO.Path]::GetFullPath($Child).TrimEnd('\')
    $p = [System.IO.Path]::GetFullPath($Parent).TrimEnd('\')
    return ($c -ieq $p) -or $c.StartsWith($p + '\', [System.StringComparison]::OrdinalIgnoreCase)
}

function Get-InputFiles([string]$RootFull) {
    $list = [System.Collections.Generic.List[object]]::new()
    $stack = [System.Collections.Generic.Stack[string]]::new()
    $stack.Push($RootFull)
    while ($stack.Count -gt 0) {
        $current = $stack.Pop()
        try { $children = @([System.IO.Directory]::EnumerateFileSystemEntries($current)) } catch {
            throw "input-files: cannot enumerate directory ${current}: $($_.Exception.Message)"
        }
        foreach ($entryPath in $children) {
            try {
                $item = Get-Item -LiteralPath $entryPath -Force
                if ($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
                    throw "reparse point is not allowed in input"
                }
                if ($item.PSIsContainer) {
                    $stack.Push($entryPath)
                } else {
                    $rel = [System.IO.Path]::GetRelativePath($RootFull, $item.FullName).Replace('\', '/')
                    $digest = Get-FileDigest $item.FullName
                    $list.Add(@{ path = $rel; bytes = $digest.bytes; sha256 = $digest.sha256 })
                }
            } catch {
                throw "input-files: failed to inspect $entryPath : $($_.Exception.Message)"
            }
        }
    }
    return $list
}

function Add-ZipSourceFile($Archive, [string]$EntryName, [string]$SourcePath) {
    $entry = $Archive.CreateEntry($EntryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $dest = $entry.Open()
    try {
        $src = [System.IO.File]::Open($SourcePath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
        try { $src.CopyTo($dest) } finally { $src.Dispose() }
    } finally {
        $dest.Dispose()
    }
}

function Assert-BundleValid([string]$BundleDir, [string]$MetaPath, [string]$ProdPath, [string]$ApprPath, [string]$WorkDir) {
    try {
        if (-not [System.IO.Directory]::Exists($BundleDir)) {
            throw "output directory does not exist: $BundleDir"
        }
        $artPath = Join-Path $BundleDir 'artifact.json'
        if (-not [System.IO.File]::Exists($artPath)) {
            throw "missing artifact.json in $BundleDir"
        }
        Invoke-Packager @('check-outer', $MetaPath, $ProdPath, $ApprPath, $artPath) 'check-outer'
        $meta = (Read-Utf8 $MetaPath 'metadata') | ConvertFrom-Json -Depth 50
        $art = (Read-Utf8 $artPath 'artifact.json') | ConvertFrom-Json -Depth 50
        $targetOs = if ($art.os) { [string]$art.os } elseif ($meta.os) { [string]$meta.os } else { 'windows' }
        $targetArch = if ($art.arch) { [string]$art.arch } elseif ($meta.arch) { [string]$meta.arch } else { 'x86_64' }
        $zipName = "$($meta.id)-$($meta.version)-$targetOs-$targetArch-$($meta.source_commit.Substring(0, 12)).zip"
        $shaName = "$zipName.sha256"
        $entries = @(Get-ChildItem -LiteralPath $BundleDir -Force)
        foreach ($entry in $entries) {
            if ($entry.PSIsContainer) { throw "unexpected subdirectory in output: $($entry.FullName)" }
        }
        $names = @($entries | ForEach-Object { $_.Name })
        foreach ($required in @($zipName, $shaName, 'artifact.json')) {
            if ($names -notcontains $required) { throw "missing expected output file: $required" }
        }
        if ($names.Count -ne 3) { throw "output directory must contain exactly the archive, .zip.sha256 and artifact.json (found $($names.Count) entries)" }

        $zipPath = Join-Path $BundleDir $zipName
        $digest = Get-FileDigest $zipPath
        if ([int64]$art.bytes -ne [int64]$digest.bytes) {
            throw "outer artifact bytes mismatch for ${zipName}: artifact declares $($art.bytes), archive has $($digest.bytes)"
        }
        if ($art.sha256 -cne $digest.sha256) {
            throw "outer artifact sha256 mismatch for $zipName"
        }
        $shaText = (Read-Utf8 (Join-Path $BundleDir $shaName) 'zip sha256').Trim()
        if ($shaText -notmatch '^[0-9a-f]{64}$' -or $shaText -cne $digest.sha256) {
            throw "outer .zip.sha256 content does not match archive SHA-256 ($shaName)"
        }
    } catch {
        throw "outer-verify: $($_.Exception.Message)"
    }

    try {
        $zipPath = Join-Path $BundleDir $zipName
        $manifestFullName = 'payload/resources/release-manifest.json'
        $dirs = [System.Collections.Generic.List[object]]::new()
        $files = [System.Collections.Generic.List[object]]::new()
        $manifestPath = Join-Path $WorkDir 'inner-manifest.json'
        $foundManifest = $false
        $archive = $null
        try {
            $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
        } catch {
            throw "cannot read ZIP archive $zipName : $($_.Exception.Message)"
        }
        try {
            if ($archive.Entries.Count -gt 10000) {
                throw "archive contains too many entries: $($archive.Entries.Count)"
            }
            foreach ($entry in $archive.Entries) {
                $fullName = $entry.FullName
                if ($fullName.EndsWith('/') -or $entry.Name -eq '') {
                    $dirs.Add(@{ path = $fullName })
                    continue
                }
                $stream = $entry.Open()
                try { $digest = Get-StreamDigest $stream } finally { $stream.Dispose() }
                if ($digest.bytes -ne [int64]$entry.Length) {
                    throw "ZIP entry uncompressed size mismatch: $fullName"
                }
                $headerCrc = [uint32]$script:crcProperty.GetValue($entry)
                if ([uint32]$digest.crc32 -ne $headerCrc) {
                    $computedHex = ([uint32]$digest.crc32).ToString('x8')
                    $headerHex = $headerCrc.ToString('x8')
                    throw "ZIP entry CRC32 checksum mismatch for ${fullName}: computed $computedHex, header $headerHex"
                }
                if ($fullName -ceq $manifestFullName) {
                    $foundManifest = $true
                    if ($digest.bytes -gt 4194304) { throw "release manifest exceeds 4 MiB size limit" }
                    $mem = [System.IO.MemoryStream]::new()
                    try {
                        $ms = $entry.Open()
                        try { $ms.CopyTo($mem) } finally { $ms.Dispose() }
                        [System.IO.File]::WriteAllBytes($manifestPath, $mem.ToArray())
                    } finally {
                        $mem.Dispose()
                    }
                }
                $files.Add(@{ path = $fullName; bytes = $digest.bytes; sha256 = $digest.sha256 })
            }
        } finally {
            $archive.Dispose()
        }
        if (-not $foundManifest) { throw "release manifest is missing from ZIP: $manifestFullName" }
        try {
            $manifestDoc = [System.Text.Json.JsonDocument]::Parse([string][System.IO.File]::ReadAllText($manifestPath, [System.Text.Encoding]::UTF8))
            $manifestDoc.Dispose()
        } catch {
            throw "release manifest is not valid JSON: $($_.Exception.Message)"
        }
        $zipEntriesPath = Join-Path $WorkDir 'zip-entries.json'
        Write-Utf8 $zipEntriesPath ([pscustomobject]@{ dirs = @($dirs.ToArray()); files = @($files.ToArray()) } | ConvertTo-Json -Depth 6 -Compress)
        Invoke-Packager @('check-inner', (Join-Path $BundleDir 'artifact.json'), $manifestPath, $zipEntriesPath) 'check-inner'
    } catch {
        throw "inner-verify: $($_.Exception.Message)"
    }
}

try {
    if (-not $script:crcProperty -or -not $script:crcUpdateMethod) {
        throw "preparation: .NET CRC32 primitives are unavailable in this PowerShell runtime"
    }
    if ([string]::IsNullOrWhiteSpace($Metadata)) {
        throw "metadata: -Metadata must be a non-empty file path"
    }
    if ([string]::IsNullOrWhiteSpace($OutputDir)) {
        throw "output-dir: -OutputDir must be a non-empty path"
    }
    if (-not $Packager -or -not [System.IO.File]::Exists($Packager)) {
        throw "preparation: prepared A2R pacs-packager.exe is required via -Packager or PACS_PACKAGER"
    }
    $script:packagerExe = (Resolve-Path -LiteralPath $Packager).ProviderPath
    $productsFull = [System.IO.Path]::GetFullPath($ProductsFile)
    $approvalsFull = [System.IO.Path]::GetFullPath($ApprovalsFile)
    $null = Read-Utf8 $productsFull 'products'
    $null = Read-Utf8 $approvalsFull 'approvals'
    $metadataFull = [System.IO.Path]::GetFullPath($Metadata)
    $outputFull = [System.IO.Path]::GetFullPath($OutputDir)

    $workRoot = $null
    if ($VerifyOnly) {
        $workRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('pacs-verify-' + [guid]::NewGuid().ToString('N'))
        [System.IO.Directory]::CreateDirectory($workRoot) | Out-Null
        try {
            $metaStage = Join-Path $workRoot 'metadata.json'
            $prodStage = Join-Path $workRoot 'products.json'
            $apprStage = Join-Path $workRoot 'approvals.json'
            Write-Utf8 $metaStage (Read-Utf8 $metadataFull 'metadata')
            Write-Utf8 $prodStage (Read-Utf8 $productsFull 'products')
            Write-Utf8 $apprStage (Read-Utf8 $approvalsFull 'approvals')
            Assert-BundleValid $outputFull $metaStage $prodStage $apprStage $workRoot
            $art = (Read-Utf8 (Join-Path $outputFull 'artifact.json') 'artifact.json') | ConvertFrom-Json -Depth 50
            [Console]::Out.WriteLine(([pscustomobject]@{ verified = $true; id = $art.id; version = $art.version; sha256 = $art.sha256; bytes = $art.bytes } | ConvertTo-Json -Compress))
        } finally {
            if ($workRoot -and [System.IO.Directory]::Exists($workRoot)) {
                try { [System.IO.Directory]::Delete($workRoot, $true) } catch { }
            }
        }
        exit 0
    }

    if (-not $InputDir) { throw "input: -InputDir is required when packaging" }
    $inputFull = [System.IO.Path]::GetFullPath($InputDir)
    if (-not [System.IO.Directory]::Exists($inputFull)) { throw "input: InputDir does not exist: $inputFull" }
    $inputItem = Get-Item -LiteralPath $inputFull -Force
    if ($inputItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
        throw "input: InputDir must not be a reparse point: $inputFull"
    }
    if (-not [System.IO.File]::Exists($metadataFull)) { throw "input: metadata file does not exist: $metadataFull" }
    if (Test-SameOrChild $metadataFull $inputFull) {
        throw "metadata: metadata file must be outside InputDir: $metadataFull"
    }
    if (Test-SameOrChild $outputFull $inputFull -or Test-SameOrChild $inputFull $outputFull) {
        throw "output-dir: OutputDir must be separate from InputDir: $outputFull"
    }
    if ([System.IO.File]::Exists($outputFull) -or [System.IO.Directory]::Exists($outputFull)) {
        throw "output-dir: OutputDir already exists and will not be overwritten: $outputFull"
    }

    $inputFiles = @(Get-InputFiles $inputFull)
    $parentDir = [System.IO.Path]::GetDirectoryName($outputFull)
    if (-not [System.IO.Directory]::Exists($parentDir)) { [System.IO.Directory]::CreateDirectory($parentDir) | Out-Null }

    $stageRoot = Join-Path $parentDir ('.pacs-stage-' + [guid]::NewGuid().ToString('N'))
    $stageOut = Join-Path $stageRoot 'out'
    [System.IO.Directory]::CreateDirectory($stageOut) | Out-Null

    $metaStage = Join-Path $stageRoot 'metadata.json'
    $prodStage = Join-Path $stageRoot 'products.json'
    $apprStage = Join-Path $stageRoot 'approvals.json'
    Write-Utf8 $metaStage (Read-Utf8 $metadataFull 'metadata')
    Write-Utf8 $prodStage (Read-Utf8 $productsFull 'products')
    Write-Utf8 $apprStage (Read-Utf8 $approvalsFull 'approvals')
    $filesJson = Join-Path $stageRoot 'files.json'
    Write-Utf8 $filesJson ([pscustomobject]@{ files = $inputFiles } | ConvertTo-Json -Depth 6 -Compress)

    $bundlePath = Join-Path $stageRoot 'bundle.json'
    Invoke-Packager @('prepare', $metaStage, $prodStage, $apprStage, $filesJson, $bundlePath) 'prepare'
    $bundle = (Read-Utf8 $bundlePath 'bundle') | ConvertFrom-Json -Depth 100
    $planPath = Join-Path $stageRoot 'plan.json'
    $zipName = [string]$bundle.plan.zip_name
    $zipPath = Join-Path $stageOut $zipName
    $manifestSource = Join-Path $stageRoot 'release-manifest.json'
    $rawBundleText = Read-Utf8 $bundlePath 'bundle'
    $bundleRaw = [System.Text.Json.JsonDocument]::Parse($rawBundleText)
    try {
        $manifestRawText = $bundleRaw.RootElement.GetProperty('manifest').GetRawText()
        $planRawText = $bundleRaw.RootElement.GetProperty('plan').GetRawText()
    } finally {
        $bundleRaw.Dispose()
    }
    Write-Utf8 $manifestSource $manifestRawText
    Write-Utf8 $planPath $planRawText

    try {
        if ($fault -eq 'compress') { throw "injected compression failure (PACS_PACKAGE_FAULT=compress)" }
        $fs = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::CreateNew)
        try {
            $archive = [System.IO.Compression.ZipArchive]::new($fs, [System.IO.Compression.ZipArchiveMode]::Create, $false)
            try {
                $relNames = @($inputFiles | ForEach-Object { $_.path })
                [Array]::Sort($relNames, [StringComparer]::Ordinal)
                foreach ($rel in $relNames) {
                    Add-ZipSourceFile $archive ("payload/" + $rel) (Join-Path $inputFull ($rel.Replace('/', '\')))
                }
                Add-ZipSourceFile $archive 'payload/resources/release-manifest.json' $manifestSource
            } finally {
                $archive.Dispose()
            }
        } finally {
            $fs.Dispose()
        }
    } catch {
        throw "compress: failed to create archive $zipName : $($_.Exception.Message)"
    }

    $zipDigest = Get-FileDigest $zipPath
    $statsPath = Join-Path $stageRoot 'zip-stats.json'
    Write-Utf8 $statsPath (@{ bytes = $zipDigest.bytes; sha256 = $zipDigest.sha256 } | ConvertTo-Json -Compress)
    $artStagePath = Join-Path $stageOut 'artifact.json'
    Invoke-Packager @('record', $planPath, $statsPath, $artStagePath) 'record'
    Write-Utf8 (Join-Path $stageOut ($zipName + '.sha256')) ($zipDigest.sha256 + "`n")

    Assert-BundleValid $stageOut $metaStage $prodStage $apprStage $stageRoot

    try {
        if ($fault -eq 'cleanup') { throw "injected staging cleanup failure (PACS_PACKAGE_FAULT=cleanup)" }
        foreach ($child in @(Get-ChildItem -LiteralPath $stageRoot -Force)) {
            if ($child.Name -eq 'out') { continue }
            if ($child.PSIsContainer) {
                [System.IO.Directory]::Delete($child.FullName, $true)
            } else {
                [System.IO.File]::Delete($child.FullName)
            }
        }
        $remaining = @(Get-ChildItem -LiteralPath $stageRoot -Force)
        if ($remaining.Count -ne 1 -or $remaining[0].Name -ne 'out') {
            throw "temporary files remain in staging after cleanup"
        }
    } catch {
        $script:keepStageOnError = $true
        throw "cleanup: failed to clean staging data for $outputFull : $($_.Exception.Message)"
    }

    if ($fault -eq 'commit') {
        [System.IO.Directory]::CreateDirectory($outputFull) | Out-Null
        Write-Utf8 (Join-Path $outputFull 'occupied.txt') 'external occupant'
    }
    try {
        if ([System.IO.File]::Exists($outputFull) -or [System.IO.Directory]::Exists($outputFull)) {
            throw "output directory already exists at commit time"
        }
        [System.IO.Directory]::Move($stageOut, $outputFull)
    } catch {
        throw "commit: could not publish output directory $outputFull : $($_.Exception.Message)"
    }
    try { [System.IO.Directory]::Delete($stageRoot, $true) } catch { }

    [Console]::Out.WriteLine(([pscustomobject]@{ output_dir = $outputFull; zip = $zipName; sha256 = $zipDigest.sha256; bytes = $zipDigest.bytes } | ConvertTo-Json -Compress))
    exit 0
} catch {
    $message = $_.Exception.Message
    if ($null -ne $stageRoot -and -not $script:keepStageOnError -and [System.IO.Directory]::Exists($stageRoot)) {
        try { [System.IO.Directory]::Delete($stageRoot, $true) } catch { }
    }
    if ($null -ne $stageRoot -and [System.IO.Directory]::Exists($stageRoot)) {
        $message = "$message (leftover temporary data at: $stageRoot)"
    }
    [Console]::Error.WriteLine("package-windows failed: $message")
    exit 1
}
