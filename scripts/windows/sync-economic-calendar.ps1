param(
  [string]$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")),
  [string]$TerminalPath = "C:\Program Files\FBS MetaTrader 5\terminal64.exe",
  [string]$SshKey = (Join-Path $HOME ".ssh\LightsailDefaultKey-us-west-2.pem"),
  [string]$RemoteHost = "ubuntu@52.34.239.239"
)

$ErrorActionPreference = "Stop"
$terminalDirectory = Split-Path -Parent $TerminalPath
$metaEditor = Join-Path $terminalDirectory "metaeditor64.exe"
if (!(Test-Path -LiteralPath $TerminalPath) -or !(Test-Path -LiteralPath $metaEditor)) {
  throw "MT5 terminal or MetaEditor was not found in $terminalDirectory"
}
if (!(Test-Path -LiteralPath $SshKey)) {
  throw "Lightsail SSH key was not found at $SshKey"
}

$terminalRoot = Join-Path $env:APPDATA "MetaQuotes\Terminal"
$dataDirectory = Get-ChildItem -LiteralPath $terminalRoot -Directory | Where-Object {
  $origin = Join-Path $_.FullName "origin.txt"
  (Test-Path -LiteralPath $origin) -and
    ((Get-Content -LiteralPath $origin -Raw).TrimEnd('\') -ieq $terminalDirectory.TrimEnd('\'))
} | Select-Object -First 1 -ExpandProperty FullName
if (!$dataDirectory) {
  throw "Could not match $TerminalPath to an MT5 data directory. Start the terminal once and retry."
}

$source = Join-Path $ProjectRoot "scripts\mt5\ExportEconomicCalendar.mq5"
$scriptDirectory = Join-Path $dataDirectory "MQL5\Scripts"
$compiledSource = Join-Path $scriptDirectory "ExportEconomicCalendar.mq5"
$compiledProgram = Join-Path $scriptDirectory "ExportEconomicCalendar.ex5"
Copy-Item -LiteralPath $source -Destination $compiledSource -Force

$compileLog = Join-Path $env:TEMP "forextestlab-mt5-compile.log"
$compiler = Start-Process -FilePath $metaEditor -ArgumentList @(
  "/compile:`"$compiledSource`"",
  "/log:`"$compileLog`""
) -PassThru -Wait
$details = if (Test-Path -LiteralPath $compileLog) { Get-Content -LiteralPath $compileLog -Raw } else { "No compiler log." }
# MetaEditor can return a non-zero process exit code after a successful command-line
# compilation. Its compiler result and emitted EX5 are the authoritative signals.
if (!(Test-Path -LiteralPath $compiledProgram) -or $details -notmatch "Result:\s+0 errors") {
  throw "MT5 calendar exporter compilation failed.`n$details"
}

# The same exporter as an MT5 Service, so an FBS terminal that is left open
# keeps writing the calendar itself (Navigator -> Services -> start
# "ForexTestLabCalendarService" once; MT5 restarts it with the terminal).
$serviceDirectory = Join-Path $dataDirectory "MQL5\Services"
New-Item -ItemType Directory -Path $serviceDirectory -Force | Out-Null
$serviceSource = Join-Path $serviceDirectory "ForexTestLabCalendarService.mq5"
$serviceText = (Get-Content -LiteralPath $source -Raw -Encoding UTF8) `
  -replace '#property script_show_inputs', '#property service' `
  -replace 'void OnStart\(\)', 'void ExportCalendarOnce()'
$serviceText += @"

// Service entry point: export now, then every 6 hours while the terminal runs.
void OnStart()
  {
   while(!IsStopped())
     {
      ExportCalendarOnce();
      for(int minute = 0; minute < 360 && !IsStopped(); minute++)
         Sleep(60000);
     }
  }
"@
Set-Content -LiteralPath $serviceSource -Value $serviceText -Encoding UTF8
$serviceLog = Join-Path $env:TEMP "forextestlab-mt5-service-compile.log"
Start-Process -FilePath $metaEditor -ArgumentList @("/compile:`"$serviceSource`"", "/log:`"$serviceLog`"") -PassThru -Wait | Out-Null
$serviceDetails = if (Test-Path -LiteralPath $serviceLog) { Get-Content -LiteralPath $serviceLog -Raw } else { "No compiler log." }
if ($serviceDetails -notmatch "Result:\s+0 errors") {
  Write-Warning "Calendar service compilation failed; the headless export still works.`n$serviceDetails"
}

$config = Join-Path $env:TEMP "forextestlab-calendar.ini"
@"
[Experts]
AllowLiveTrading=0
AllowDllImport=0
Enabled=1

[StartUp]
Symbol=EURUSD
Period=M15
Script=ExportEconomicCalendar
ShutdownTerminal=1
"@ | Set-Content -LiteralPath $config -Encoding ASCII

$calendarFile = Join-Path $terminalRoot "Common\Files\forextestlab-calendar.csv"
# Other MT5 installs (e.g. a prop-firm terminal) can stay open; only this
# install matters, because MT5 runs one instance per install folder.
$openTerminal = Get-Process terminal64 -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -and ($_.Path -ieq $TerminalPath) }
if ($openTerminal) {
  if (!(Test-Path -LiteralPath $calendarFile)) {
    throw "FBS MT5 is open and no calendar export exists yet. Start the ForexTestLabCalendarService service in its Navigator -> Services."
  }
  $age = (Get-Date) - (Get-Item -LiteralPath $calendarFile).LastWriteTime
  if ($age.TotalHours -gt 26) {
    throw "FBS MT5 is open but its calendar service has not written for $([int]$age.TotalHours) hours. Start ForexTestLabCalendarService in Navigator -> Services."
  }
  # Do not upload a file the service is still writing.
  if ($age.TotalMinutes -lt 2) { Start-Sleep -Seconds 120 }
} else {
  $terminal = Start-Process -FilePath $TerminalPath -ArgumentList "/config:$config" -PassThru
  try {
    $terminal | Wait-Process -Timeout 900 -ErrorAction Stop
  } catch {
    if (!$terminal.HasExited) { Stop-Process -Id $terminal.Id -Force }
    throw "MT5 calendar export exceeded 15 minutes."
  }
}

if (!(Test-Path -LiteralPath $calendarFile)) {
  throw "MT5 finished without creating $calendarFile"
}
if ((Get-Item -LiteralPath $calendarFile).Length -lt 512) {
  throw "MT5 produced an unexpectedly small calendar export."
}

$sshOptions = @(
  "-o", "BatchMode=yes",
  "-o", "StrictHostKeyChecking=accept-new",
  "-o", "ConnectTimeout=15",
  "-i", $SshKey
)
& scp -q @sshOptions $calendarFile "${RemoteHost}:/home/ubuntu/forextestlab/data/forextestlab-calendar.csv.incoming"
if ($LASTEXITCODE -ne 0) { throw "Calendar upload failed." }

Write-Output "Economic calendar exported and uploaded successfully."
