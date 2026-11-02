# Compatibility

Veylo captures with Ctrl+C and applies with Ctrl+V, so an app works if it supports both on a selection.

"Verified" means it was exercised end to end (hotkey -> popup -> Apply). "Untested" means it has not been tried yet; it likely works but is not claimed.

| App | Status | Notes |
| --- | --- | --- |
| Own WinForms test window (multiline TextBox) | Verified | Automated by `pnpm e2e:hotkey` and `pnpm smoke:win32` |
| Chrome / Edge (inputs, textareas, contenteditable) | Untested | Expected to work |
| Slack desktop | Untested | Expected to work |
| WhatsApp Desktop / Web | Untested | Expected to work |
| Microsoft Word | Untested | Paste may carry formatting from the target; check |
| Microsoft Teams | Untested | |
| VS Code | Untested | |
| Notepad | Untested | Not auto-tested; see manual checklist |
| Terminals (Windows Terminal, cmd, PowerShell) | Excluded by default | Ctrl+C there interrupts running programs |
| Apps run as Administrator | Not supported unless Veylo is elevated | Windows input isolation (UIPI) |
| Password fields | Not supported | Apps block copy from them, so there is nothing to capture |

Fill in the table by running `docs/manual-test-checklist.md` in each app.
