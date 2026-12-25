# App-local, pinned official Node runtime; does not modify PATH or system Node.
# Source: https://nodejs.org/en/blog/release/v24.24.0/
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$AppPath,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$version = 'v24.24.0'
$temp = $null
try {
    # PROCESSOR_ARCHITEW6432 exposes native architecture under emulation/WOW64.
    $architecture = $env:PROCESSOR_ARCHITEW6432
    if (-not $architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
    switch ($architecture) {
        'AMD64' {
            $platform = 'win-x64'
            $expectedHash = '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e'
        }
        'ARM64' {
            $platform = 'win-arm64'
            $expectedHash = 'd195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096'
        }
        default { throw "Unsupported Windows architecture: $architecture. Windows x64 or ARM64 is required." }
    }
    $runtime = Join-Path (Join-Path $AppPath 'runtime') $version
    $node = Join-Path $runtime 'node.exe'
    function Assert-NodeHash([string]$Path) {
        $actualHash = (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash
        if ($actualHash -ne $expectedHash) {
            throw "Pinned Node SHA256 verification failed: $Path. Do not execute this file. Remove the unverified runtime and reinstall from the official source."
        }
    }
    if (-not (Test-Path -LiteralPath $node -PathType Leaf)) {
        if ($VerifyOnly) { throw 'Pinned runtime is missing. Run Install-Bench.cmd first.' }
        [void](New-Item -ItemType Directory -Path $runtime -Force)
        $temp = Join-Path $runtime ('node-' + [Guid]::NewGuid().ToString('N') + '.download')
        $uri = "https://nodejs.org/dist/$version/$platform/node.exe"
        Write-Host "Fetching pinned official Node $version ($platform)"
        # PowerShell 5.1 uses .NET Framework TLS defaults, which can be outdated.
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -Uri $uri -UseBasicParsing -OutFile $temp -TimeoutSec 180
        Assert-NodeHash $temp
        Move-Item -LiteralPath $temp -Destination $node
    }
    Assert-NodeHash $node
    $env:NODE_OPTIONS = ''
    $env:NODE_PATH = ''
    $reportedVersion = & $node --version
    if ($LASTEXITCODE -ne 0 -or $reportedVersion -ne $version) { throw 'Pinned Node version check failed.' }
    & $node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync(':memory:'); db.close();"
    if ($LASTEXITCODE -ne 0) { throw 'Node SQLite capability check failed.' }
    Write-Host "PINNED RUNTIME READY: $version ($platform)"
    exit 0
} catch {
    Write-Error -Message $_.Exception.Message -ErrorAction Continue
    exit 1
} finally {
    if ($temp -and (Test-Path -LiteralPath $temp -PathType Leaf)) {
        Remove-Item -LiteralPath $temp -Force
    }
}
