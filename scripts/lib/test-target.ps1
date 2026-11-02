param(
  [Parameter(Mandatory = $true)][string]$InitialTextFile,
  [Parameter(Mandatory = $true)][string]$StateFile
)
# A tiny, self-owned window used only by LocalWrite's automated tests.
# It shows a multiline text box, selects all of its initial text, and mirrors its content to
# $StateFile so tests can verify what an app would see. It never touches any other window.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$form = New-Object System.Windows.Forms.Form
$form.Text = 'LocalWrite Test Target'
$form.Width = 520
$form.Height = 300
$form.StartPosition = 'CenterScreen'
$form.TopMost = $true

$tb = New-Object System.Windows.Forms.TextBox
$tb.Multiline = $true
$tb.Dock = 'Fill'
$tb.Font = New-Object System.Drawing.Font('Segoe UI', 11)
$tb.Text = [System.IO.File]::ReadAllText($InitialTextFile)
$tb.Add_KeyDown({
  # Multiline WinForms text boxes do not handle Ctrl+A themselves.
  if ($_.Control -and $_.KeyCode -eq 'A') { $tb.SelectAll(); $_.SuppressKeyPress = $true }
})
$form.Controls.Add($tb)

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 150
$timer.Add_Tick({
  $json = @{ text = $tb.Text; selLength = $tb.SelectionLength } | ConvertTo-Json -Compress
  [System.IO.File]::WriteAllText($StateFile, $json, (New-Object System.Text.UTF8Encoding($false)))
})
$timer.Start()

Add-Type -Namespace LW -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr hwnd);
'@

$form.Add_Shown({
  # Windows only lets a process take focus after it has produced input. Tap an unassigned key
  # (VK 0xE8, which no application reacts to) so the test window can come to the front.
  [LW.Native]::keybd_event(0xE8, 0, 0, [UIntPtr]::Zero)
  [LW.Native]::keybd_event(0xE8, 0, 2, [UIntPtr]::Zero)
  [void][LW.Native]::SetForegroundWindow($form.Handle)
  $form.Activate()
  $tb.Focus()
  $tb.SelectAll()
})
[void]$form.ShowDialog()
