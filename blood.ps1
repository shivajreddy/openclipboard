$BloodArgs = $args
$ErrorActionPreference = 'Stop'
$previousLink = $env:LINK
$resource = $null
Push-Location $PSScriptRoot
try {
    $env:Path = "$PSScriptRoot\.tools\llvm;$PSScriptRoot\.tools\blood\bin;$env:Path"
    $rc = 'rc.exe'
    if (!$env:VCToolsInstallDir) {
        $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
        $vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
        if (!$vs) { throw 'Install the Visual Studio Desktop development with C++ workload.' }
        $vc = Get-Content "$vs\VC\Auxiliary\Build\Microsoft.VCToolsVersion.default.txt" -First 1
        $tools = "$vs\VC\Tools\MSVC\$($vc.Trim())"
        $kits = "${env:ProgramFiles(x86)}\Windows Kits\10"
        $sdk = (Get-ChildItem "$kits\Lib" -Directory | Where-Object { Test-Path "$($_.FullName)\um\x64\kernel32.lib" } | Sort-Object Name -Descending | Select-Object -First 1).Name
        $rc = "$kits\bin\$sdk\x64\rc.exe"
        $env:LIB = "$tools\lib\x64;$kits\Lib\$sdk\um\x64;$kits\Lib\$sdk\ucrt\x64"
        $env:INCLUDE = "$tools\include;$kits\Include\$sdk\ucrt;$kits\Include\$sdk\shared;$kits\Include\$sdk\um"
    }
    if ($BloodArgs[0] -eq 'build' -and !($BloodArgs -match '^--emit|^--help$')) {
        $null = New-Item -ItemType Directory -Path dist -Force
        $resource = "$PSScriptRoot\dist\ocb-$PID.res"
        & $rc /nologo /fo $resource native\openclipboard.rc
        if ($LASTEXITCODE) { throw 'Cannot compile OpenClipboard resources.' }
        $env:LINK = "$previousLink `"$resource`""
    }
    & blood.exe @BloodArgs
    exit $LASTEXITCODE
} finally {
    $env:LINK = $previousLink
    if ($resource) { Remove-Item -LiteralPath $resource -ErrorAction SilentlyContinue }
    Pop-Location
}
