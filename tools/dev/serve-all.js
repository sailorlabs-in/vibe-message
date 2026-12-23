#!/usr/bin/env node
/**
 * Runs `nx run-many -t serve` and makes sure every dev process dies with it.
 *
 * On Windows, Ctrl+C does not take down the whole tree: Next.js (its server and the Turbopack
 * worker processes), Vite and the webpack watchers can outlive their parents. Each orphan that
 * loses its console gets a new console window, so stale windows pile up in Alt+Tab and the ports
 * stay taken. This runner:
 *   1. before starting, stops leftovers from earlier runs (this repo's dev processes and any node
 *      process listening on the dev ports);
 *   2. on Ctrl+C, termination or when nx exits, stops the same set again.
 *
 * Usage: node tools/dev/serve-all.js [extra nx args]    (npm run serve-all)
 *        node tools/dev/serve-all.js --clean-only       (npm run dev:clean)
 */
const { spawn, spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const DEV_PORTS = [3200, 3201, 3202, 3203];
const IS_WINDOWS = process.platform === 'win32';

const args = process.argv.slice(2);
const cleanOnly = args.includes('--clean-only');
const nxArgs = args.filter((a) => a !== '--clean-only');

/** Stops this repo's dev processes. Never touches the Nx daemon, editors or this process. */
function cleanup(reason) {
  if (IS_WINDOWS) {
    const script = `
$root = '${ROOT.replace(/'/g, "''").toLowerCase()}'
$ports = @(${DEV_PORTS.join(',')})
$self = ${process.pid}
$procs = @(Get-CimInstance Win32_Process)
$kill = New-Object 'System.Collections.Generic.HashSet[int]'
foreach ($p in $procs) {
  $c = $p.CommandLine
  if (-not $c -or $p.ProcessId -eq $self -or $p.Name -ne 'node.exe') { continue }
  $l = $c.ToLower()
  $isRepoDev = $l.Contains($root) -and $l -match '(next|vite|webpack-cli|run-executor|nx\\.js|nx[\\\\/]bin|\\.next[\\\\/]dev)' -and $l -notmatch '(daemon|tsserver|eslint|vscode|claude)'
  $isAppWatch = $l -match '--preserve-symlinks --watch dist[\\\\/]main\\.js'
  if ($isRepoDev -or $isAppWatch) { [void]$kill.Add([int]$p.ProcessId) }
}
$holders = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $ports -contains $_.LocalPort } | Select-Object -ExpandProperty OwningProcess -Unique
foreach ($h in $holders) {
  $hp = $procs | Where-Object { $_.ProcessId -eq $h }
  if ($hp -and $hp.Name -eq 'node.exe' -and $h -ne $self) {
    [void]$kill.Add([int]$h)
    $parent = $procs | Where-Object { $_.ProcessId -eq $hp.ParentProcessId }
    if ($parent -and $parent.Name -eq 'node.exe' -and $parent.CommandLine -match '--watch') { [void]$kill.Add([int]$parent.ProcessId) }
  }
}
foreach ($id in $kill) { try { Stop-Process -Id $id -Force -ErrorAction Stop } catch {} }
Write-Output $kill.Count
`;
    const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      windowsHide: true,
    });
    const count = parseInt((res.stdout || '').trim(), 10) || 0;
    if (count > 0) {
      console.log(`[serve-all] ${reason}: stopped ${count} leftover dev process(es).`);
    }
    return;
  }

  // macOS / Linux: the child runs in its own process group (see below), so killing the group is
  // enough for the exit path. For stale runs, free the dev ports.
  for (const port of DEV_PORTS) {
    spawnSync('sh', ['-c', `lsof -ti tcp:${port} -sTCP:LISTEN | xargs -r kill -9`], {
      stdio: 'ignore',
    });
  }
}

cleanup('Before start');
if (cleanOnly) {
  process.exit(0);
}

const nxBin = require.resolve('nx/bin/nx.js', { paths: [ROOT] });
const child = spawn(process.execPath, [nxBin, 'run-many', '-t', 'serve', ...nxArgs], {
  cwd: ROOT,
  stdio: 'inherit',
  env: process.env,
  // POSIX: own process group so the whole tree can be signalled at once.
  detached: !IS_WINDOWS,
});

let stopping = false;
function stop(code, reason) {
  if (stopping) {
    return;
  }
  stopping = true;
  if (!IS_WINDOWS && child.pid) {
    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      /* already gone */
    }
  }
  cleanup(reason);
  process.exit(code);
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) {
  process.on(signal, () => stop(130, `On ${signal}`));
}
child.on('exit', (code) => stop(code ?? 0, 'On exit'));
child.on('error', (err) => {
  console.error('[serve-all] Could not start nx:', err.message);
  stop(1, 'On error');
});
