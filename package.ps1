$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    & .\blood.ps1 build --release --opt s -o Relay.exe
    if ($LASTEXITCODE) { throw 'Relay build failed.' }
    $null = New-Item -ItemType Directory -Path dist -Force
    $files = @('Relay.exe', 'web', 'README.md', 'NOTICE.txt')
    $tools = Split-Path (Split-Path (Get-Command blood.exe).Source)
    foreach ($notice in 'UNICODE-LICENSE.txt', 'THIRD-PARTY-NOTICES.md', 'LICENSE') {
        if (Test-Path "$tools\$notice") { $files += "$tools\$notice" }
    }
    Compress-Archive -Path $files -DestinationPath dist\Relay-Windows-x64.zip -Force
    Get-Item dist\Relay-Windows-x64.zip | Select-Object FullName, Length
} finally { Pop-Location }
