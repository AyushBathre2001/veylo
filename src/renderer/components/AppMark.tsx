import iconUrl from '../assets/icon.png'

/** Product mark. Decorative: the adjacent heading carries the name. */
export function AppMark({ className = 'size-5' }: { className?: string }): React.JSX.Element {
  return <img src={iconUrl} alt="" className={`${className} shrink-0`} />
}
