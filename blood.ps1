$BloodArgs = $args
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $env:Path = "$PSScriptRoot\.tools\llvm;$PSScriptRoot\.tools\blood\bin;$env:Path"
    if (!$env:VCToolsInstallDir) {
        $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
        $vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
        if (!$vs) { throw 'Install the Visual Studio Desktop development with C++ workload.' }
        $vc = Get-Content "$vs\VC\Auxiliary\Build\Microsoft.VCToolsVersion.default.txt" -First 1
        $tools = "$vs\VC\Tools\MSVC\$($vc.Trim())"
        $kits = "${env:ProgramFiles(x86)}\Windows Kits\10"
        $sdk = (Get-ChildItem "$kits\Lib" -Directory | Where-Object { Test-Path "$($_.FullName)\um\x64\kernel32.lib" } | Sort-Object Name -Descending | Select-Object -First 1).Name
        $env:LIB = "$tools\lib\x64;$kits\Lib\$sdk\um\x64;$kits\Lib\$sdk\ucrt\x64"
        $env:INCLUDE = "$tools\include;$kits\Include\$sdk\ucrt;$kits\Include\$sdk\shared;$kits\Include\$sdk\um"
    }
    & blood.exe @BloodArgs
    exit $LASTEXITCODE
} finally { Pop-Location }
