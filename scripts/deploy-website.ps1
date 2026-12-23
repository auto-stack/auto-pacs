[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $DistDir,
    [string] $Server = 'visus@112.74.45.241'
)

$ErrorActionPreference = 'Stop'
$dist = (Resolve-Path -LiteralPath $DistDir).Path
foreach ($file in @('index.html', 'v1/stable/index.json', 'v1/preview/index.json', 'reconciliation.json')) {
    if (!(Test-Path -LiteralPath (Join-Path $dist $file) -PathType Leaf)) {
        throw "Missing deployment file: $file"
    }
}

function Invoke-Native {
    param([string] $Program, [string[]] $NativeArgs)
    & $Program @NativeArgs
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}

$root = '/home/visus/auto-pacs'
$sshOptions = @('-o', 'BatchMode=yes', '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=10', '-o', 'ServerAliveCountMax=2')
$archive = [IO.Path]::GetTempFileName()
try {
    Invoke-Native tar.exe @('-czf', $archive, '-C', $dist, '.')
    $digest = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    Invoke-Native ssh (@('-n') + $sshOptions + @($Server, "mkdir -p $root/incoming $root/deploy"))
    Invoke-Native scp ($sshOptions + @(
        (Join-Path $PSScriptRoot 'server/activate-site.sh'),
        (Join-Path $PSScriptRoot 'server/install-nginx.sh'),
        "${Server}:$root/deploy/"
    ))
    Invoke-Native scp ($sshOptions + @($archive, "${Server}:$root/incoming/$digest.tar.gz"))
    Invoke-Native ssh (@('-n') + $sshOptions + @($Server, "bash $root/deploy/activate-site.sh $digest"))
} finally {
    Remove-Item -LiteralPath $archive -ErrorAction SilentlyContinue
}
Write-Output 'First install or TLS renewal: sudo bash /home/visus/auto-pacs/deploy/install-nginx.sh'
