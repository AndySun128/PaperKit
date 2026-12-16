param([ValidateSet("Check","Install","Start","Fonts")][string]$Mode="Install")
$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$env:PYTHONUTF8 = "1"
$env:PYTHONIOENCODING = "utf-8"
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
function Find-PaperKitPython {
    $candidate = @("$PSScriptRoot\.runtime\Scripts\python.exe")
    $candidate += @(Get-Command python.exe -All -ErrorAction SilentlyContinue | Where-Object { $_.Source -notmatch '\\Microsoft\\WindowsApps\\python.exe$' } | ForEach-Object { $_.Source })
    foreach ($version in "3.13","3.14","3.12","3.11","3.10") {
        foreach ($hive in "HKCU","HKLM") {
            $key = Get-Item -LiteralPath ("{0}:\Software\Python\PythonCore\{1}\InstallPath" -f $hive,$version) -ErrorAction SilentlyContinue
            if ($key) { $candidate += $key.GetValue("ExecutablePath") }
        }
        $candidate += "$env:LOCALAPPDATA\Programs\Python\Python$($version.Replace('.',''))\python.exe"
    }
    foreach ($file in $candidate) {
        if ($file -and (Test-Path -LiteralPath $file -PathType Leaf)) {
            try {
                & $file -I -B -c "import sys,ssl,ctypes;sys.exit(0 if (3,10)<=sys.version_info[:2] and sys.maxsize>2**32 else 1)" 2>$null
                if ($LASTEXITCODE -eq 0) { return $file }
            } catch { continue }
        }
    }
}
try {
    $python = Find-PaperKitPython
    if (!$python -and $Mode -eq "Install") {
        Write-Host "正在为当前用户安装 Python 3.13 x64..."
        if (Get-Command winget.exe -ErrorAction SilentlyContinue) {
            & winget.exe install --id Python.Python.3.13 --exact --scope user --source winget --silent --accept-package-agreements --accept-source-agreements
            $python = Find-PaperKitPython
        }
        if (!$python) {
            $file = Join-Path ([IO.Path]::GetTempPath()) ("paperkit-"+[guid]::NewGuid()+".exe")
            try {
                [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
                Invoke-WebRequest -UseBasicParsing "https://www.python.org/ftp/python/3.13.12/python-3.13.12-amd64.exe" -OutFile $file
                $sig = Get-AuthenticodeSignature -LiteralPath $file
                if ($sig.Status -ne "Valid" -or $sig.SignerCertificate.Subject -notmatch 'Python Software Foundation') { throw "Python 安装程序签名验证失败" }
                $job=Start-Process -FilePath $file -ArgumentList "/quiet InstallAllUsers=0 Include_launcher=0 Include_test=0 PrependPath=0" -Wait -PassThru -WindowStyle Hidden
                if ($job.ExitCode -ne 0) { throw "Python 安装失败，代码 $($job.ExitCode)" }
                $python = Find-PaperKitPython
            } finally {
                if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
            }
        }
    }
    if (!$python) { throw "未找到 64 位 Python 3.10 或更高版本，请运行 install.bat。" }
    & $python -B -X utf8 "$PSScriptRoot\setup_runtime.py" $Mode
    exit $LASTEXITCODE
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }
