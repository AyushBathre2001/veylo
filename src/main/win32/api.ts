import koffi from 'koffi'

/** Raw Win32 bindings (user32 + kernel32). Windows only; nothing here touches Electron. */
const user32 = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')

const MOUSEINPUT = koffi.struct('MOUSEINPUT', {
  dx: 'int32',
  dy: 'int32',
  mouseData: 'uint32',
  dwFlags: 'uint32',
  time: 'uint32',
  dwExtraInfo: 'uintptr_t'
})
const KEYBDINPUT = koffi.struct('KEYBDINPUT', {
  wVk: 'uint16',
  wScan: 'uint16',
  dwFlags: 'uint32',
  time: 'uint32',
  dwExtraInfo: 'uintptr_t'
})
const INPUT_UNION = koffi.union('INPUT_UNION', { mi: MOUSEINPUT, ki: KEYBDINPUT })
export const INPUT = koffi.struct('INPUT', { type: 'uint32', u: INPUT_UNION })
const RECT = koffi.struct('RECT', {
  left: 'int32',
  top: 'int32',
  right: 'int32',
  bottom: 'int32'
})

export const api = {
  GetForegroundWindow: user32.func('intptr_t __stdcall GetForegroundWindow()'),
  GetWindowRect: user32.func('bool __stdcall GetWindowRect(intptr_t hwnd, _Out_ RECT *rect)'),
  SetForegroundWindow: user32.func('bool __stdcall SetForegroundWindow(intptr_t hwnd)'),
  IsWindow: user32.func('bool __stdcall IsWindow(intptr_t hwnd)'),
  GetWindowThreadProcessId: user32.func(
    'uint32 __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)'
  ),
  GetAsyncKeyState: user32.func('int16 __stdcall GetAsyncKeyState(int vk)'),
  SendInput: user32.func('uint32 __stdcall SendInput(uint32 count, INPUT *inputs, int size)'),

  GetClipboardSequenceNumber: user32.func('uint32 __stdcall GetClipboardSequenceNumber()'),
  OpenClipboard: user32.func('bool __stdcall OpenClipboard(intptr_t owner)'),
  CloseClipboard: user32.func('bool __stdcall CloseClipboard()'),
  EmptyClipboard: user32.func('bool __stdcall EmptyClipboard()'),
  EnumClipboardFormats: user32.func('uint32 __stdcall EnumClipboardFormats(uint32 format)'),
  GetClipboardData: user32.func('void *__stdcall GetClipboardData(uint32 format)'),
  SetClipboardData: user32.func('void *__stdcall SetClipboardData(uint32 format, void *mem)'),
  RegisterClipboardFormatW: user32.func(
    'uint32 __stdcall RegisterClipboardFormatW(str16 name)'
  ),

  GlobalAlloc: kernel32.func('void *__stdcall GlobalAlloc(uint32 flags, size_t bytes)'),
  GlobalFree: kernel32.func('void *__stdcall GlobalFree(void *mem)'),
  GlobalLock: kernel32.func('void *__stdcall GlobalLock(void *mem)'),
  GlobalUnlock: kernel32.func('bool __stdcall GlobalUnlock(void *mem)'),
  GlobalSize: kernel32.func('size_t __stdcall GlobalSize(void *mem)'),

  // Electron forbids external ArrayBuffers (so koffi.view crashes); copy through Buffers instead.
  CopyFromPtr: kernel32.func('void __stdcall RtlMoveMemory(_Out_ uint8_t *dst, void *src, size_t n)'),
  CopyToPtr: kernel32.func('void __stdcall RtlMoveMemory(void *dst, uint8_t *src, size_t n)'),

  OpenProcess: kernel32.func(
    'void *__stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'
  ),
  CloseHandle: kernel32.func('bool __stdcall CloseHandle(void *handle)'),
  QueryFullProcessImageNameW: kernel32.func(
    'bool __stdcall QueryFullProcessImageNameW(void *process, uint32 flags, _Out_ uint16_t *name, _Inout_ uint32_t *size)'
  )
}

export { koffi }
