import { Notification } from 'electron'
import { appIcon } from './icon'

/** Brief, non-blocking notice. Never include user text here. */
export function notify(title: string, body: string): void {
  if (Notification.isSupported()) new Notification({ title, body, silent: true, icon: appIcon() }).show()
}
