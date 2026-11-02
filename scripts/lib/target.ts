import { spawn, execSync, type ChildProcess } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getForegroundWindow } from '../../src/main/win32/foreground'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/**
 * A window owned by the test (see test-target.ps1). Tests must only send keys while
 * `isForeground()` is true, so they can never type into one of the user's own windows.
 */
export class TestTarget {
  readonly pid: number
  private constructor(
    private readonly proc: ChildProcess,
    private readonly dir: string,
    private readonly stateFile: string
  ) {
    this.pid = proc.pid!
  }

  /** Process name of the target. Not "powershell.exe", so default exclusions don't apply. */
  static readonly EXE_NAME = 'lw-test-target.exe'

  static async launch(initialText: string): Promise<TestTarget> {
    const dir = mkdtempSync(join(tmpdir(), 'localwrite-target-'))
    const exe = join(dir, TestTarget.EXE_NAME)
    copyFileSync(
      join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      exe
    )
    const textFile = join(dir, 'initial.txt')
    const stateFile = join(dir, 'state.json')
    writeFileSync(textFile, initialText, 'utf8')

    const script = join(process.cwd(), 'scripts', 'lib', 'test-target.ps1')
    const proc = spawn(
      exe,
      ['-STA', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-InitialTextFile', textFile, '-StateFile', stateFile],
      { stdio: 'ignore' }
    )
    const t = new TestTarget(proc, dir, stateFile)
    for (let i = 0; i < 60 && !(t.isForeground() && t.state()?.selLength); i++) await sleep(200)
    if (!t.isForeground()) {
      t.close()
      throw new Error(
        `Test window did not become the foreground window (foreground: ${getForegroundWindow()?.processName}). No keys were sent.`
      )
    }
    await sleep(500)
    return t
  }

  isForeground(): boolean {
    return getForegroundWindow()?.pid === this.pid
  }

  /** Throws unless the test window is in front, so keys are never sent to anything else. */
  assertForeground(): void {
    if (!this.isForeground()) {
      throw new Error(`Test window is not in the foreground (${getForegroundWindow()?.processName}).`)
    }
  }

  state(): { text: string; selLength: number } | null {
    if (!existsSync(this.stateFile)) return null
    try {
      return JSON.parse(readFileSync(this.stateFile, 'utf8').replace(/^\uFEFF/, ''))
    } catch {
      return null
    }
  }

  async text(): Promise<string> {
    await sleep(400) // state file refreshes every 150 ms
    return this.state()?.text ?? ''
  }

  close(): void {
    try {
      execSync(`taskkill /PID ${this.pid} /F`, { stdio: 'ignore' })
    } catch {
      /* already closed */
    }
    try {
      rmSync(this.dir, { recursive: true, force: true })
    } catch {
      /* ignore */
    }
  }
}
