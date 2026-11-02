# Veylo

A local-first, Grammarly-style writing assistant for Windows. Select text in almost any app, press a hotkey, and get a corrected or improved version from a model running on your own machine through [Ollama](https://ollama.com). Nothing leaves your computer.

## How it works

1. Select text in any app (browser, Slack, WhatsApp, Word, Notepad, ...).
2. Press the hotkey (default `Alt+Shift+G`).
3. A popup appears near the cursor and runs the default action (Correct).
4. Choose **Apply** (replaces the selection), **Copy**, or **Dismiss** (`Esc`).

Veylo never replaces text without you pressing Apply. If the selection changed or the target window lost focus, it copies the suggestion to the clipboard instead and tells you.

The **Writer** window is for manual use: paste text, pick Correct, Improve or Rewrite, copy the result.

## Requirements

- Windows 10/11, x64
- [Ollama](https://ollama.com/download) running locally
- Node.js 22+ and pnpm (only for development)

## Set up the model

```powershell
ollama pull llama3.2:3b-instruct-q4_K_M
```

This is the default model. See `docs/benchmark.md` for how it was chosen. You can pick any installed model in the Writer window or in Settings.

## Install

Build the installer (see below) and run `release\Veylo Setup 0.1.0.exe`. The installer is unsigned, so Windows SmartScreen may warn you the first time: choose *More info -> Run anyway*.

Veylo lives in the system tray. Closing the Writer window does not quit it. Use the tray menu to open Settings, pause the hotkey, or quit.

## Develop

```powershell
pnpm install
pnpm dev            # run with hot reload
pnpm typecheck
pnpm test           # unit tests
pnpm run pack       # unpacked app in release\win-unpacked
pnpm run dist       # NSIS installer in release\
```

Use `pnpm run pack`, not `pnpm pack`: the latter is a built-in pnpm command that makes an unrelated tarball.

Other scripts:

| Script | Purpose |
| --- | --- |
| `pnpm benchmark` | Compare models on a fixed set of sentences |
| `pnpm smoke:win32` | Live capture/apply check against its own test window |
| `pnpm e2e:hotkey` | Hotkey -> popup -> Apply against its own test window (sends keystrokes) |
| `pnpm e2e:settings` | Settings UI checks through the debug port (no keystrokes) |

The live scripts only ever type into a window they create themselves. Don't touch the keyboard while they run.

## Settings

Open from the tray menu or the Writer window.

- Ollama URL and a connection test
- Model, default action, hotkey (click the field and press the new combo)
- Launch at startup, pause, and “Check while I type”
- Excluded apps: the hotkey and the live check do nothing in these (terminals by default)

## Privacy

- Text is sent only to the Ollama URL you configure. By default that must be loopback (`localhost`, `127.0.0.1`, `::1`). Using another host needs the explicit "Allow remote Ollama" switch.
- Your text is never logged, stored, or sent to analytics. There are no network calls other than to Ollama.
- The only file Veylo writes is `settings.json` in its app data folder (settings only, no text).
- To capture a selection Veylo briefly uses the clipboard (Ctrl+C), then restores what was there. The copy is marked so Windows clipboard history and cloud clipboard skip it.
- With “Check while I type” on, Veylo also reads the focused text box while you write. That stays on this computer, is not saved, and can be turned off. Apply still waits for you, and it replaces the whole field.
- Windows can't read selected text directly from many apps, so the hotkey uses the clipboard. Live check only works in apps that expose the text box.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Status says Ollama is not running | Start Ollama, then use *Test connection* in Settings |
| Model not found | `ollama pull <model>` or choose another in Settings |
| Hotkey does nothing | Check it isn't paused in the tray menu, the app isn't in the excluded list, and another program doesn't use the same combo |
| Hotkey failed to register at startup | Pick a different combo in Settings |
| Nothing selected message | Select text first; some apps (e.g. some games, remote desktops) don't support Ctrl+C |
| Apply copied to clipboard instead | The target window changed or doesn't accept paste. Press Ctrl+V yourself |
| Apps running as Administrator ignore it | Windows blocks input from a normal app to an elevated one. Run Veylo as Administrator for those |
| First result is slow | The model is loading into memory; later requests are faster |

## Limits

- Input is capped at 8000 characters.
- Requests time out after 60 seconds.
- Windows only for now.
- Quality depends on the local model; small models can miss subtle errors.

See `docs/compatibility.md` for which apps have been verified and `docs/manual-test-checklist.md` to test your own apps.
