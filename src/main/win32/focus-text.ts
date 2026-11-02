import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface FocusedField {
  text: string
  x: number
  y: number
  width: number
  height: number
}

/**
 * Reads the focused control through UI Automation. The script itself is written once;
 * the field text is only streamed back and is never logged or stored.
 */
const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  "$WarningPreference = 'SilentlyContinue'",
  "$InformationPreference = 'SilentlyContinue'",
  "$VerbosePreference = 'SilentlyContinue'",
  "$utf8 = New-Object System.Text.UTF8Encoding $false",
  '[Console]::OutputEncoding = $utf8',
  '[Console]::InputEncoding = $utf8',
  'Add-Type -AssemblyName UIAutomationClient',
  'Add-Type -AssemblyName UIAutomationTypes',
  'function Read-Focused {',
  '  try {',
  '    $el = [System.Windows.Automation.AutomationElement]::FocusedElement',
  '    if ($null -eq $el) { return @{ ok = $false } }',
  '    $password = $false',
  '    try { $password = [bool]$el.Current.IsPassword } catch {}',
  '    if ($password) { return @{ ok = $false } }',
  '    $text = $null',
  '    try {',
  '      $vp = $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)',
  '      if ($vp) { $text = [string]$vp.Current.Value }',
  '    } catch {}',
  '    if ([string]::IsNullOrEmpty($text)) {',
  '      try {',
  '        $tp = $el.GetCurrentPattern([System.Windows.Automation.TextPattern]::Pattern)',
  "        if ($tp) { $text = [string]$tp.DocumentRange.GetText(8001) }",
  '      } catch {}',
  '    }',
  '    if ([string]::IsNullOrEmpty($text)) { return @{ ok = $false } }',
  '    if ($text.Length -gt 8000) { return @{ ok = $false } }',
  '    $x = 0; $y = 0; $w = 0; $h = 0',
  '    try {',
  '      $r = $el.Current.BoundingRectangle',
  '      if (-not $r.IsEmpty) {',
  '        $x = [int][Math]::Round($r.X)',
  '        $y = [int][Math]::Round($r.Y)',
  '        $w = [int][Math]::Round($r.Width)',
  '        $h = [int][Math]::Round($r.Height)',
  '      }',
  '    } catch {}',
  '    return @{ ok = $true; text = $text; x = $x; y = $y; width = $w; height = $h }',
  '  } catch {',
  '    return @{ ok = $false }',
  '  }',
  '}',
  'while ($true) {',
  '  $line = [Console]::In.ReadLine()',
  '  if ($null -eq $line) { break }',
  "  if ($line.Trim() -eq 'quit') { break }",
  "  if ($line.Trim() -eq 'poll') {",
  '    $result = Read-Focused',
  '    [Console]::Out.WriteLine(($result | ConvertTo-Json -Compress -Depth 3))',
  '    [Console]::Out.Flush()',
  '  }',
  '}'
].join('\r\n')

const POLL_MS = 1500

let child: ChildProcessWithoutNullStreams | null = null
let pending: ((line: string | null) => void) | null = null
let generation = 0

function powershellPath(): string {
  return join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

function failPending(line: string | null): void {
  const resolve = pending
  pending = null
  resolve?.(line)
}

function stopChild(): void {
  const current = child
  child = null
  if (!current) return
  try {
    current.stdin.write('quit\n')
  } catch {
    // The process is already gone.
  }
  current.kill()
}

function startChild(): ChildProcessWithoutNullStreams | null {
  const gen = ++generation
  stopChild()
  try {
    const script = join(tmpdir(), 'veylo-uia-focus.ps1')
    writeFileSync(script, SCRIPT, 'utf8')
    const proc = spawn(powershellPath(), ['-NoProfile', '-STA', '-NoLogo', '-File', script], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })
    proc.stderr.resume()
    proc.on('exit', () => {
      if (child === proc) child = null
      if (generation === gen) failPending(null)
    })
    const lines = createInterface({ input: proc.stdout })
    lines.on('line', (line) => {
      // PowerShell sometimes writes CLIXML progress records. Only a JSON object is a poll result.
      if (line.trim().startsWith('{')) failPending(line)
    })
    child = proc
    return proc
  } catch {
    child = null
    return null
  }
}

function parseLine(line: string | null): FocusedField | null {
  if (!line) return null
  try {
    const raw = JSON.parse(line) as {
      ok?: boolean
      text?: unknown
      x?: unknown
      y?: unknown
      width?: unknown
      height?: unknown
    }
    if (!raw.ok || typeof raw.text !== 'string') return null
    const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
    return {
      text: raw.text,
      x: num(raw.x),
      y: num(raw.y),
      width: num(raw.width),
      height: num(raw.height)
    }
  } catch {
    return null
  }
}

/** The focused text box, or null when it cannot be read. Never throws. */
export async function readFocused(): Promise<FocusedField | null> {
  const proc = child ?? startChild()
  if (!proc) return null
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (pending === finish) {
        pending = null
        stopChild()
      }
      resolve(null)
    }, POLL_MS)
    const finish = (line: string | null): void => {
      clearTimeout(timer)
      resolve(parseLine(line))
    }
    pending = finish
    try {
      proc.stdin.write('poll\n')
    } catch {
      clearTimeout(timer)
      pending = null
      stopChild()
      resolve(null)
    }
  })
}

export function stopFocusReader(): void {
  failPending(null)
  stopChild()
}
