# Veylo

A local writing assistant for Windows. Select a sentence in almost any app, press a hotkey, and Veylo rewrites it on your own machine through [Ollama](https://ollama.com). Nothing leaves your computer.

**Start here:** [Try it](#try-it) · [Five results](#five-results-from-one-sentence) · [Install](#install) · [Settings](#settings)

## Try it

```mermaid
flowchart LR
  select[Select text] --> hotkey["Hotkey Alt+Shift+G"]
  hotkey --> correct[Correct]
  correct --> card[Suggestion card]
  card --> tone[Pick a tone]
  tone --> card
  card --> choice[Apply, Copy, or Dismiss]
```

1. Select text in any app: a browser, Slack, WhatsApp, Word, Notepad, and so on.
2. Press the hotkey. The default is `Alt+Shift+G`.
3. A card opens beside the cursor and runs **Correct** on that selection.
4. Press `2` through `5`, or click a tone, to restyle the same sentence.
5. **Apply** replaces the selection. **Copy** puts it on the clipboard. **Dismiss** (`Esc`) leaves the original alone.

Veylo reads text only when you press the hotkey. It never replaces text until you press Apply. If the selection changed, or the other window lost focus, it copies the suggestion instead and tells you.

The **Writer** window is the same set of buttons without a hotkey: paste a sentence, pick a result, and copy it. Open it from the tray.

## Five results from one sentence

Every result keeps the meaning, names, and facts. Correct changes as little as possible. The other four restyle that same sentence. Results are written as plain sentences: no em dashes or en dashes.

| Key | Result | What you get |
| --- | --- | --- |
| `1` | **Correct** | Grammar, spelling, and punctuation. Wording stays put. This is the default. |
| `2` | **Professional** | Clear and polite, ready for work. |
| `3` | **Casual** | Relaxed everyday speech. |
| `4` | **Modern** | Current and clean, without leaning on slang. |
| `5` | **Gen Z** | Natural current slang that a reader can still follow. No forced memes. |

On the card, Correct sits on its own row. The four tones sit on the row under it. The Writer window uses the same order. Settings lets you choose which one the hotkey runs first.

<details>
<summary>A walk-through</summary>

Select this in Notepad, then press `Alt+Shift+G`:

> hey can you send the report by friday its kind of urgent

The card opens on **Correct**, which fixes the spelling and punctuation and leaves the voice alone. Then:

- `2` makes it something you could send to a coworker.
- `3` keeps it easy and spoken.
- `4` cleans it up without turning it formal.
- `5` says the same thing in current slang.

Apply puts the version you picked back into Notepad. The other versions stay available until you dismiss the card.

</details>

## Requirements

- Windows 10 or 11, x64
- [Ollama](https://ollama.com/download) installed locally (Veylo can start it for you; see Settings)
- Node.js 22+ and pnpm, only if you are developing

## Install

Build the installer (see [Develop](#develop)) and run `release\Veylo Setup 0.1.0.exe`. The installer is unsigned, so Windows SmartScreen may warn you the first time: choose *More info*, then *Run anyway*.

Veylo lives in the system tray. Closing the Writer window does not quit it. Use the tray menu to open Settings, pause the hotkey, or quit.

You do not need `pnpm dev` after it is installed. With **Start Ollama when Veylo starts** on (the default), Veylo tries to launch local Ollama if the API is not already up.

<details>
<summary>Set up the model</summary>

```powershell
ollama pull llama3.2:3b
```

That is the default model. `docs/benchmark.md` records how it was chosen. You can pick any installed model in the Writer window or in Settings.

</details>

## Develop

```powershell
pnpm install
pnpm dev            # run with hot reload
pnpm typecheck
pnpm test           # unit tests
pnpm run pack       # unpacked app in release\win-unpacked
pnpm run dist       # NSIS installer in release\
```

Use `pnpm run pack`, not `pnpm pack`. The latter is a built-in pnpm command that makes an unrelated tarball.

<details>
<summary>Other scripts</summary>

| Script | Purpose |
| --- | --- |
| `pnpm benchmark` | Compare models on a fixed set of sentences |
| `pnpm smoke:win32` | Live capture and apply check against its own test window |
| `pnpm e2e:hotkey` | Hotkey, popup, then Apply against its own test window (sends keystrokes) |
| `pnpm e2e:settings` | Settings UI checks through the debug port (no keystrokes) |

Those live scripts only type into a window they create themselves. Don't touch the keyboard while they run.

</details>

## Settings

Open Settings from the tray menu or the Writer window.

- Ollama URL, connection test, and optional auto-start of local Ollama
- Model, default action, and hotkey (click the field and press the new combo)
- Launch Veylo at startup, and pause
- Excluded apps: the hotkey does nothing in these. Terminals are excluded by default, because Ctrl+C can stop a running command.

## Privacy

- Text is sent only to the Ollama URL you configure. By default that must be loopback (`localhost`, `127.0.0.1`, or `::1`). Another host needs the explicit "Allow remote Ollama" switch.
- Your text is never logged, stored, or sent to analytics. There are no network calls other than to Ollama.
- The only file Veylo writes is `settings.json` in its app data folder. That file holds settings, not your writing.
- To capture a selection, Veylo briefly uses the clipboard (Ctrl+C), then restores what was there. The copy is marked so Windows clipboard history and cloud clipboard skip it.
- Text is read only when you press the shortcut, and replaced only when you press Apply.

<details>
<summary>Troubleshooting</summary>

| Symptom | Fix |
| --- | --- |
| Status says Ollama is not running | Turn on *Start Ollama when Veylo starts* in Settings, install Ollama if needed, or start it yourself, then use *Test connection* |
| Model not found | `ollama pull <model>`, or choose another in Settings |
| Hotkey does nothing | Check that it is not paused in the tray, the app is not excluded, and another program is not using the same combo |
| Hotkey failed to register at startup | Pick a different combo in Settings |
| Nothing selected | Select text first. Some apps, such as some games and remote desktops, do not support Ctrl+C |
| Apply copied to the clipboard instead | The target window changed or does not accept paste. Press Ctrl+V yourself |
| Apps running as Administrator ignore it | Windows blocks input from a normal app into an elevated one. Run Veylo as Administrator for those |
| The first result is slow | The model is loading into memory. Later requests are faster |

</details>

## Limits

- Input is capped at 8000 characters.
- Requests time out after 60 seconds.
- Windows only for now.
- Quality depends on the local model. Small models can miss subtle errors.

See `docs/compatibility.md` for which apps have been checked, and `docs/manual-test-checklist.md` to test your own apps.
