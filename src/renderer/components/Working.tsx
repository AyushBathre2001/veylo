/** Shown in the result panel while a model request is in flight. */
export function Working({
  label,
  elapsed,
  onCancel
}: {
  label: string
  elapsed: number
  onCancel: () => void
}): React.JSX.Element {
  return (
    <div className="flex h-full flex-col gap-2.5" role="status" aria-live="polite">
      <div className="skeleton h-3 w-11/12 rounded-full" />
      <div className="skeleton h-3 w-4/5 rounded-full" />
      <div className="skeleton h-3 w-3/5 rounded-full" />
      <p className="mt-auto flex items-center gap-3 text-xs text-slate-700">
        <span>
          {label}… {elapsed}s
          {elapsed >= 5 ? ' · the model may be loading' : ''}
        </span>
        <button className="font-medium text-blue-800 underline" onClick={onCancel}>
          Cancel
        </button>
      </p>
    </div>
  )
}
