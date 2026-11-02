# Manual test checklist

Run this in each target app. Use throwaway text, not important documents. Ollama must be running.

Test sentence: `i has went to the stor yesterday and buyed three apple`

## Per app

- [ ] Type or paste the test sentence into a text field and select it
- [ ] Press the hotkey: popup appears near the cursor within about a second
- [ ] A corrected sentence appears (auto-run Correct)
- [ ] **Apply**: the selection in the app is replaced, popup closes, focus returns to the app
- [ ] Undo (Ctrl+Z) in the app restores the original in one step (note if not)
- [ ] Clipboard contents from before are restored (copy something recognisable first, then check after)
- [ ] Select nothing, press the hotkey: a clear "nothing selected" message, no changes
- [ ] Select text, press the hotkey, click another window, press Apply: no text is pasted into the wrong place
- [ ] **Copy** puts the suggestion on the clipboard
- [ ] `Esc` dismisses the popup and returns focus to the app

## Global

- [ ] Tray menu: Open writer, Settings, Pause (hotkey stops working), Quit
- [ ] Settings: change the hotkey by recording a new combo; old combo stops working
- [ ] Settings: add an app to Excluded apps; the hotkey then does nothing there
- [ ] Stop Ollama: popup shows a clear error, not a hang
- [ ] Select a very long text (over 8000 characters): clear too-long message
- [ ] Launch at startup (installed build only): app starts hidden in the tray after sign-in
- [ ] Keyboard only: popup and settings usable without a mouse, focus is visible

## Record results

Update `docs/compatibility.md` with the result per app.
