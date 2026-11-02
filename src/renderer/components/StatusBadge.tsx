import type { OllamaStatus } from '@shared/contracts'

/** Connection status shown as text plus an icon, never color alone. */
export function StatusBadge({ status }: { status: OllamaStatus | null }): React.JSX.Element {
  const label = !status ? 'Checking…' : status.ok ? 'Connected' : 'Offline'
  const icon = !status ? '…' : status.ok ? '✓' : '✕'
  const tone = !status
    ? 'bg-slate-200 text-slate-700'
    : status.ok
      ? 'bg-emerald-100 text-emerald-950'
      : 'bg-red-100 text-red-950'
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${tone}`} role="status">
      <span aria-hidden="true">{icon}</span>
      {label}
    </span>
  )
}
