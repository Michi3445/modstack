# Baut den Offline-Installer Modstack-Setup.exe.
# Die fertige Windows-ZIP (Modstack-win.zip) wird in die EXE eingebettet. Das Setup lädt nichts nach.
param(
    [Parameter(Mandatory = $true)][string] $Zip,
    [Parameter(Mandatory = $true)][string] $Output
)

$ErrorActionPreference = 'Stop'
$Zip = [IO.Path]::GetFullPath($Zip)
$Output = [IO.Path]::GetFullPath($Output)
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'Der .NET-Framework-C#-Compiler fehlt.' }
if (-not (Test-Path -LiteralPath $Zip -PathType Leaf)) { throw 'Modstack-win.zip fehlt.' }

$root = Split-Path $PSScriptRoot -Parent
$version = (Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Ungültige Version in package.json.' }

$workspace = Join-Path ([IO.Path]::GetTempPath()) ("modstack-setup-build-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $workspace | Out-Null
try {
    $versionFile = Join-Path $workspace 'version.txt'
    [IO.File]::WriteAllText($versionFile, $version)
    $info = Join-Path $workspace 'Version.cs'
    [IO.File]::WriteAllText($info, "[assembly: System.Reflection.AssemblyVersion(`"$version.0`")]`r`n[assembly: System.Reflection.AssemblyFileVersion(`"$version.0`")]`r`n[assembly: System.Reflection.AssemblyInformationalVersion(`"$version`")]`r`n")
    New-Item -ItemType Directory -Path ([IO.Path]::GetDirectoryName($Output)) -Force | Out-Null
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/out:$Output" `
        "/win32icon:$(Join-Path $root 'assets\modstack.ico')" `
        "/resource:$Zip,Modstack-win.zip" "/resource:$versionFile,Modstack.version" "/resource:$(Join-Path $root 'assets\modstack.ico'),Modstack.ico" `
        /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
        /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:Microsoft.CSharp.dll `
        (Join-Path $PSScriptRoot 'Setup.cs') (Join-Path $PSScriptRoot 'InstallPackage.cs') $info
    if ($LASTEXITCODE -ne 0) { throw 'Modstack-Setup.exe konnte nicht erstellt werden.' }
    Get-Item -LiteralPath $Output | Select-Object Name, Length
} finally {
    Remove-Item -LiteralPath $workspace -Recurse -Force -ErrorAction SilentlyContinue
}
