$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & .\blood.ps1 build --release --opt s -o ocb.exe
    if ($LASTEXITCODE) { throw 'OpenClipboard build failed.' }
    if ((Get-Item ocb.exe).VersionInfo.ProductName -ne 'OpenClipboard') { throw 'Missing OpenClipboard resources.' }
    $files = @('ocb.exe', 'web', 'README.md', 'NOTICE.txt')
    $tools = Split-Path (Split-Path (Get-Command blood.exe).Source)
    foreach ($notice in 'UNICODE-LICENSE.txt', 'THIRD-PARTY-NOTICES.md', 'LICENSE') {
        if (Test-Path "$tools\$notice") { $files += "$tools\$notice" }
    }
    Compress-Archive -Path $files -DestinationPath dist\OpenClipboard-Windows-x64.zip -Force
    Get-Item dist\OpenClipboard-Windows-x64.zip | Select-Object FullName, Length
} finally { Pop-Location }
