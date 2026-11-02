export function Banner({
  tone,
  title,
  children
}: {
  tone: 'error' | 'warn'
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  const cls =
    tone === 'error'
      ? 'border-red-200 bg-red-50 text-red-900'
      : 'border-amber-200 bg-amber-50 text-amber-900'
  return (
    <div className={`rounded-lg border p-2.5 text-sm shadow-sm ${cls}`} role="alert">
      <strong className="font-medium">{title}.</strong> {children}
    </div>
  )
}
