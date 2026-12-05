import { useEffect, useState, type ReactNode, type UIEvent } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useAppState } from './AppState'
import { Dock, type DockEntry } from './Dock'
import { NAV } from './nav'
import { Notice, ToolbarSlot } from './ui'

export function Shell(): ReactNode {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { fatal, announcement, editing, setEditing, scan, changed, failing, applyDisabled, apply } =
    useAppState()

  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [lifted, setLifted] = useState(false)

  const handleScroll = (event: UIEvent<HTMLElement>): void => {
    setLifted(event.currentTarget.scrollTop > 1)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        if (editing === undefined) return
        event.preventDefault()
        setEditing(undefined)
        return
      }

      const target = event.target
      const typing =
        target instanceof HTMLElement &&
        ['input', 'select', 'textarea'].includes(target.tagName.toLowerCase())
      if (typing) return

      if (event.metaKey && event.key >= '1' && event.key <= '5') {
        const destination = NAV[Number(event.key) - 1]
        if (!destination) return
        event.preventDefault()
        navigate(destination.path)
        return
      }

      if (event.metaKey && event.key === 'Enter') {
        if (pathname !== '/changes' || applyDisabled) return
        event.preventDefault()
        apply()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editing, setEditing, navigate, pathname, applyDisabled, apply])

  const dockItems: DockEntry[] = NAV.map((item) => {
    const badge: DockEntry['badge'] =
      item.path === '/repos' && scan && scan.rows.length > 0
        ? { value: scan.rows.length }
        : item.path === '/doctor' && failing > 0
          ? { value: failing }
          : item.path === '/changes' && changed > 0
            ? { value: changed, accent: true }
            : undefined
    return { to: item.path, label: item.label, icon: item.icon, badge }
  })

  return (
    <>
      <div aria-live="polite" role="status" className="visually-hidden">
        {announcement}
      </div>

      <header className={lifted ? 'titlebar lifted' : 'titlebar'} data-tauri-drag-region>
        <h1 className="titlebar-title">{NAV.find((item) => item.path === pathname)?.label}</h1>
        <div className="toolbar" ref={setSlot} />
      </header>

      <main onScroll={handleScroll}>
        <ToolbarSlot.Provider value={slot}>
          {fatal ? <Notice kind="fail">{fatal}</Notice> : null}
          <Outlet />
        </ToolbarSlot.Provider>
      </main>

      <Dock items={dockItems} />
    </>
  )
}
