$ErrorActionPreference = 'Stop'
$previousCpu = $env:BLOOD_CPU
Push-Location $PSScriptRoot
try {
    # Blood requires AVX2 by default. Downloads must also start on older PCs.
    $env:BLOOD_CPU = 'generic'
    & .\blood.ps1 build --release --opt s -o ocb.exe
    if ($LASTEXITCODE) { throw 'OpenClipboard build failed.' }
    if ((Get-Item ocb.exe).VersionInfo.ProductName -ne 'OpenClipboard') { throw 'Missing OpenClipboard resources.' }
    $files = @('ocb.exe', 'web', 'docs', 'README.md', 'LICENSE', 'NOTICE.txt')
    $tools = Split-Path (Split-Path (Get-Command blood.exe).Source)
    foreach ($notice in 'UNICODE-LICENSE.txt', 'THIRD-PARTY-NOTICES.md') {
        if (Test-Path "$tools\$notice") { $files += "$tools\$notice" }
    }
    Compress-Archive -Path $files -DestinationPath dist\OpenClipboard-Windows-x64.zip -Force
    Get-Item dist\OpenClipboard-Windows-x64.zip | Select-Object FullName, Length
} finally {
    $env:BLOOD_CPU = $previousCpu
    Pop-Location
}
