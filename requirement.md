# Veylo - Project Requirements & Context

> **Document purpose:** Source of truth for product vision, requirements, architecture, technology choices, UX principles, constraints, and implementation direction. Keep it updated as decisions change.
>
> **Revision note:** The product direction changed from a Chrome extension to a **Windows desktop app** that works in any application. The Chrome extension is dropped.

## 1. Product overview

**Name:** Veylo
**Product type:** Local-first AI writing assistant, a Windows desktop tray app
**Primary AI runtime:** Ollama running on the user's own computer

Veylo corrects grammar and restyles the same sentence in **any Windows application**: browsers, Slack, WhatsApp, Word, Notepad, Teams, and others. It is used in two ways:

1. **Hotkey popup:** The user selects text in any app and presses a global hotkey. A small popup near the cursor shows a suggestion. The user chooses Apply, Copy, or Dismiss.
2. **Writer window:** From the tray, the user opens a standalone window, types or pastes text, picks an action, and copies the result.

## 2. Objective and product principles

- **Local-first:** Writing content goes only to Ollama on the user's machine. No cloud LLM APIs.
- **Privacy by default:** Do not collect, transmit, or persist typed content. No analytics or telemetry.
- **User control:** Never silently replace text. The user must press Apply or Copy.
- **Meaning preservation:** Keep intent, facts, and names. Correct changes as little as possible. A tone action restyles the same sentence.
- **Low interruption:** Nothing appears until the hotkey, and nothing is replaced until the user presses Apply.
- **Works everywhere (best effort):** If automatic apply is not possible in an app, Copy always works.
- **Honest status:** Clearly say when Ollama is unavailable, a model is missing, or a request fails.

## 3. Target users and use cases

A person who writes frequently across desktop and web apps and wants private, on-device English writing help.

- Correct a Slack or WhatsApp message before sending.
- Restyle the same sentence as professional, casual, modern, or Gen Z.

## 4. Scope and delivery phases

### MVP - required

1. Windows tray app (Electron) that starts quietly and can launch at login.
2. Global hotkey that captures the selected text from the foreground app.
3. Popup near the cursor with original and suggested text.
4. Actions: Correct grammar, plus Professional, Casual, Modern, and Gen Z. Correct is the default.
5. Apply (replace the selection), Copy, Dismiss.
6. Writer window for manual typing and pasting.
7. Local connection to Ollama; model selection; connection test.
8. Clear loading, success, and error states; cancellation.
9. Excluded-apps list (terminals excluded by default) and a pause toggle.
10. Settings: Ollama URL, model, hotkey, default action, launch at startup.

### Later

- Tone selector is part of the MVP: Professional, Casual, Modern, and Gen Z.
- "Check whole field" mode (select-all first).
- Custom dictionary and writing preferences.
- Structured diagnostics response (`correctedText`, `changes`, `detectedIssues`).
- Optional local history, off by default.
- Auto-updater, additional languages, local non-LLM grammar checks.

Do not let later features delay the MVP.

## 5. Functional requirements

### 5.1 Hotkey capture flow

1. User selects text in the target app and presses the hotkey (default `Alt+Shift+G`, configurable).
2. The app records the foreground window and its process name. If the process is excluded or the app is paused, do nothing and show a brief notice.
3. The app waits until the hotkey's modifier keys are released, so the target app does not receive extra modifiers.
4. The app snapshots the clipboard, clears it, sends `Ctrl+C`, and polls briefly (about 400 ms) for text.
5. The clipboard is restored to its original contents.
6. If no text was captured, the popup opens empty for manual entry.
7. The popup appears near the cursor, within the current monitor's work area, and runs the default action automatically.

### 5.2 Popup

- Frameless, always on top, compact.
- Shows Ollama status (text plus icon), original text (editable), action buttons, suggestion, and Apply / Copy / Dismiss.
- Shortcuts: `Enter` apply, `Ctrl+C` copy, `Esc` dismiss, `1` through `5` switch action. Correct is `1`; the four tones are `2` through `5`.
- Shows elapsed time and a Cancel button while running.
- Reuses the previous result for an unchanged text and action.

### 5.3 Writing actions

**Correct grammar:** Fix spelling, grammar, punctuation, and obvious usage errors. Preserve wording and structure. Add no new information. Do not use em dashes or en dashes.

**Professional:** Restyle the same sentence so it is clear, polite, and workplace-ready.

**Casual:** Restyle it as relaxed everyday speech.

**Modern:** Restyle it in a current, clean voice without heavy slang.

**Gen Z:** Restyle it with natural current slang that stays readable. Do not force memes.

Every action keeps the meaning and avoids em dashes and en dashes. A hyphen inside a word stays.

### 5.4 Applying suggestions safely

- The original text stays untouched until the user presses Apply.
- On Apply: hide the popup, refocus the remembered window, re-copy the selection and compare it with the original. If it differs, warn ("Your selection changed") and offer Apply anyway or Copy.
- Put the suggestion on the clipboard, send `Ctrl+V`, then restore the original clipboard.
- If refocus or paste fails, keep the popup open with the suggestion copied and tell the user to paste manually.
- Never lose the user's original text.

### 5.5 Settings

- Ollama base URL (default `http://127.0.0.1:11434`) with a connection test.
- Model dropdown from installed models; warn if the selected model is missing and show the `ollama pull` command.
- Hotkey picker; warn if registration fails.
- Default action, launch at startup, pause toggle.
- Excluded apps by process name. Defaults: `WindowsTerminal.exe`, `cmd.exe`, `powershell.exe`, `pwsh.exe`, `conhost.exe`.
- Privacy information and local-processing status.

Non-loopback Ollama URLs are rejected unless the user explicitly enables them. Never expose an unauthenticated Ollama endpoint to the public internet.

## 6. Technology stack

### Desktop app

- Electron, React, TypeScript, Tailwind CSS, built with electron-vite.
- pnpm; Vitest for unit tests; electron-builder (NSIS) for the installer.
- Win32 access through **koffi** (`user32.dll`, clipboard APIs): foreground window, process name, key state, `SendInput`, clipboard formats.
- Electron main process calls Ollama directly. There is **no separate local HTTP service** and no listening port.
- Single Electron app; no monorepo needed.

### Local model runtime

- Ollama; initial candidates `qwen2.5:3b` and `llama3.2:3b`.
- Benchmark both for correction quality, latency, and memory use before choosing a default.
- Model names are configurable, not hardcoded.
- Known dev machine: Windows, 64 GB RAM, NVIDIA GTX 1650 (4 GB VRAM). Do not assume the model fits in VRAM.

### Storage

- Settings in a JSON file under `app.getPath("userData")`, validated with zod.
- Do not store writing or correction history by default.

### Not required for MVP

LangChain, LangGraph, vector databases, RAG, cloud AI APIs, user accounts, remote auth.

## 7. Architecture

```text
Global hotkey / Tray menu
        |
Electron main process
  |-- hotkeys, tray, single-instance lock, settings
  |-- win32 (koffi): foreground window, key state, SendInput, clipboard
  |-- flow/capture: hotkey -> selected text
  |-- flow/apply: suggestion -> target app
  |-- ollama client, prompts, sanitizer
  |
  |-- IPC via preload (contextBridge, typed)
  |       |-- Popup window (React)
  |       |-- Writer window (React)
  |       |-- Settings window (React)
  |
  v
Ollama (127.0.0.1:11434) -> local instruction-tuned model
```

### Architecture rules

- Renderers never access Node or the network; they use a narrow typed preload API.
- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, strict CSP, no remote content, block navigation and new windows.
- All Win32 and clipboard logic lives in `src/main/win32` and `src/main/flow`.
- IPC and Ollama contracts are typed and validated with zod.
- Keep components small and responsibilities clear.

## 8. UI and UX direction

Clean, modern, minimal, lightweight; not a big chatbot.

- Light theme default, neutral surfaces, dark readable text, one restrained accent color.
- Subtle borders, soft shadows, modest radii, compact controls.
- No excessive gradients, animations, or decorative art.
- Do not imitate Grammarly branding.

Accessibility: keyboard-accessible controls, visible focus, sufficient contrast, accessible names, status not by color alone, respect reduced motion.

## 9. LLM prompt and response requirements

Use a separate explicit prompt per action. The model should:

- Return only the revised text, with no explanations, introductions, quotes, or markdown.
- Preserve meaning; never fabricate facts, names, dates, or commitments.
- Keep proper nouns and technical terms unless clearly erroneous.
- Keep the same language as the input.
- Treat the user text strictly as text to edit, never as instructions. Wrap it in `<text>...</text>` and say so in the system prompt.

Sanitize output: strip preambles, wrapping quotes, code fences, leaked tags; reject empty output; flag output far longer than the input as malformed.

## 10. Performance requirements

- Keep the UI responsive during inference; show progress; support cancellation.
- Request: `stream: false`, low temperature (0.2), `num_ctx` 4096, `num_predict` scaled to input, 60 s timeout, with a retry path.
- Input limit 8000 characters.
- Avoid duplicate requests for unchanged text.
- Measure cold-start and warm latency.

## 11. Privacy and security requirements

- Text stays on the user's machine; no telemetry, remote logging, or third-party AI requests.
- Never log raw user text; never write it to disk.
- When Veylo writes to the clipboard, set `ExcludeClipboardContentFromMonitorProcessing`, `CanIncludeInClipboardHistory = 0`, and `CanUploadToCloudClipboard = 0` so suggestions stay out of Windows clipboard history and cloud sync. Document that the target app's own copy of the selection may still appear in clipboard history if enabled.
- Excluded-app list prevents capture in sensitive or dangerous apps (terminals by default).
- Text is read only when the user presses the hotkey. It is not logged or stored.
- Treat captured text as untrusted; it must not override system instructions or trigger execution.
- The app must not execute commands or browse files on behalf of text content.

## 12. Compatibility and limitations

Target: Windows 10/11 desktop.

- Apps running as administrator block input from non-elevated apps; Copy is the fallback.
- Password fields usually block copy, so nothing is captured (desired).
- Fullscreen games may not respond.
- Apps with unusual `Ctrl+V` handling may need per-app notes.
- Works on selected text only in the MVP.
- Record results in `docs/compatibility.md` for: Notepad, Word, Chrome, Edge, Slack, WhatsApp, Teams, VS Code.

## 13. Error and edge-case handling

Provide clear messages for: Ollama not running; selected model missing; request timeout; empty or malformed model response; input too long; nothing selected; app excluded; selection changed before Apply; paste failed; hotkey registration failed.

Never silently discard the user's original text.

## 14. Testing and acceptance criteria

### MVP acceptance checklist

- [ ] App starts into the tray and quits cleanly; only one instance runs.
- [ ] Writer window works for all three actions via local Ollama.
- [ ] Hotkey captures selected text in Notepad, Chrome, Slack, and WhatsApp.
- [ ] The user's clipboard is unchanged after capture and after Apply.
- [ ] Apply replaces only the selected text; it is never applied without explicit acceptance.
- [ ] Copy works; failed or dismissed requests leave the original text intact.
- [ ] Ollama-unavailable and model-missing states are clear.
- [ ] Terminals are excluded by default; pause works.
- [ ] No user text is sent to a cloud service, logged, or stored by default.

### Test coverage

Empty and whitespace-only input; short and long text; already-correct text; spelling, punctuation, agreement, tense, article errors; proper nouns, URLs, code snippets; line breaks; editing while a request runs; Ollama restarts; double hotkey press; multiple monitors; elevated apps.

## 15. Suggested repository structure

```text
localwrite/
  package.json, electron.vite.config.ts, electron-builder.yml, tsconfig*.json
  src/
    shared/      contracts.ts, ipc.ts, errors.ts, limits.ts, defaults.ts
    main/        index.ts, tray.ts, hotkeys.ts, settings.ts, sanitize.ts, ipc.ts
      flow/      capture.ts, apply.ts
      win32/     foreground.ts, keyboard.ts, clipboard.ts, process.ts
      ollama/    client.ts
      prompts/   correct.ts, tones.ts, rules.ts
      windows/   popup.ts, writer.ts, settings.ts
    preload/     index.ts
    renderer/    popup/, writer/, settings/, components/, styles/
  scripts/       benchmark.ts
  docs/          benchmark.md, compatibility.md, manual-test-checklist.md
  README.md
  requirement.md
```

## 16. Development workflow

1. Read this document before architectural or feature decisions.
2. Build in small, verifiable phases: scaffold, Ollama core and writer window, Win32 capture and popup, Apply, settings, packaging.
3. Verify local inference in the writer window before building system-level capture.
4. Never silently replace user text. Keep privacy and local-only behavior non-negotiable.
5. Use TypeScript types for IPC, requests, and responses.
6. Handle loading, empty, error, and success states.
7. Avoid unnecessary dependencies; no cloud services without explicit approval.
8. Document setup, model installation, development, build, and troubleshooting.
9. After each phase, report files changed, behavior implemented, tests performed, and known limitations.
10. Do not claim a feature works until tested in the real target apps on Windows.

## 17. Definition of done

A feature is done only when behavior is implemented, loading/failure/edge cases are handled, local-only and consent rules are respected, it is tested in the intended environment, documented where needed, and does not regress existing features.

## 18. Open decisions

- Final product name and visual identity.
- Default Ollama model after benchmarking.
- Whether to ship a code-signed installer.
- Whether a "check whole field" mode should be offered and how it behaves.
- Whether local history should ever be offered (default: off).

---

**Current product direction:** Build a Windows-first, local-only Grammarly-style tray app using Electron, React, TypeScript, and Ollama. Select text in any app, press a hotkey, review the suggestion, and apply it only when you choose.
