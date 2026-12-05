import { useCallback, useEffect, useRef, useState, type ReactNode, type UIEvent } from 'react'
import { applyPlan, listBackups, planFiles, restoreBackup } from '@lib/apply'
import { scanRepos } from '@lib/cli'
import { runChecks } from '@lib/diagnostics'
import { importFromSystem } from '@lib/import'
import { loadManifest, saveManifest, validateManifest } from '@lib/manifest'
import { listAgentKeys, listDiskKeys, onePasswordState } from '@lib/onepassword'
import type { Manifest } from '@shared/manifest'
import type {
  AgentKey,
  ApplyOutcome,
  BackupIndex,
  Check,
  DiskKey,
  GeneratePlan,
  OnePasswordState,
  RepoScan
} from '@shared/types'
import { Dock, type DockEntry } from './Dock'
import { Notice, ToolbarSlot } from './ui'
import { ChangesView } from './views/ChangesView'
import { DoctorView } from './views/DoctorView'
import { FoldersView, type EditingState } from './views/FoldersView'
import { KeysView } from './views/KeysView'
import { ReposView } from './views/ReposView'

type Tab = 'folders' | 'keys' | 'repos' | 'doctor' | 'changes'

const NAV: { id: Tab; label: string; icon: DockEntry['icon'] }[] = [
  { id: 'folders', label: 'Folders', icon: 'folder' },
  { id: 'keys', label: 'Keys', icon: 'key' },
  { id: 'repos', label: 'Repositories', icon: 'branch' },
  { id: 'doctor', label: 'Doctor', icon: 'shield' },
  { id: 'changes', label: 'Changes', icon: 'pencil' }
]

export function App(): ReactNode {
  const [tab, setTab] = useState<Tab>('folders')
  // The toolbar's action slot. Null for the first paint only: the ref callback
  // fills it in, and the views' buttons portal into it on the next render.
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  const [lifted, setLifted] = useState(false)
  // The rule open in Folders' editor. This lives here rather than inside
  // FoldersView because changing tabs unmounts the view entirely — a draft
  // held in local state would simply vanish on the way to another tab and
  // back, with no warning. Keeping it here means it survives the trip.
  const [editing, setEditing] = useState<EditingState>()
  // A one-shot message for the live region below, for outcomes that happen
  // inside a view (an undo offer, a restore's confirm step) and would
  // otherwise be entirely invisible to a screen reader — nothing about them
  // moves focus or changes a heading. Cleared a few seconds after it's set,
  // guarded so a newer message that arrived in the meantime isn't clobbered
  // by the older message's own cleanup.
  const [note, setNote] = useState<string>()
  const announce = useCallback((message: string) => {
    setNote(message)
    window.setTimeout(() => {
      setNote((current) => (current === message ? undefined : current))
    }, 4000)
  }, [])
  // The dock floats over the page rather than beside it, so whenever it
  // would be sitting on top of something the page needs clicked, it has to
  // get out of the way. The decision itself — scroll, resize, focus, and the
  // page's own content all feeding one live re-evaluation — lives in Dock
  // itself; this is just the handle onto the page it measures against.
  const mainRef = useRef<HTMLElement | null>(null)
  const [manifest, setManifest] = useState<Manifest>()
  const [notes, setNotes] = useState<string[]>([])
  const [plan, setPlan] = useState<GeneratePlan>()
  const [checks, setChecks] = useState<Check[]>([])
  const [agent, setAgent] = useState<AgentKey[]>([])
  const [disk, setDisk] = useState<DiskKey[]>([])
  const [onePassword, setOnePassword] = useState<OnePasswordState>()
  const [scan, setScan] = useState<RepoScan>()
  const [scanError, setScanError] = useState<string>()
  const [backups, setBackups] = useState<BackupIndex[]>([])
  const [outcome, setOutcome] = useState<ApplyOutcome>()
  const [applyError, setApplyError] = useState<string>()
  const [removeOrphans, setRemoveOrphans] = useState(false)
  const [fatal, setFatal] = useState<string>()
  const [busy, setBusy] = useState<Record<string, boolean>>({})

  // A note is only ever about to happen — "confirm this" — or just happened
  // — "removed that" — so once whatever it was about is actually resolved,
  // it has nothing left to say and has to get out of the way immediately
  // rather than wait out its own timer. Without this, confirming a restore
  // and having it fail on the spot would sit behind "confirm restoring…"
  // in the one place a screen reader hears from for up to four seconds —
  // exactly the failure it was supposed to help surface sooner.
  useEffect(() => {
    setNote(undefined)
  }, [fatal, applyError, scanError, outcome])

  const mark = (key: string, value: boolean): void =>
    setBusy((current) => ({ ...current, [key]: value }))

  const refreshKeys = useCallback(async () => {
    setAgent(await listAgentKeys())
    setDisk(await listDiskKeys())
  }, [])

  // Start from the manifest if there is one, otherwise derive it from the
  // config already on disk so the app opens on the real setup.
  useEffect(() => {
    void (async () => {
      try {
        const loaded = await loadManifest()
        if (loaded.existed) setManifest(loaded.manifest)
        else {
          const imported = await importFromSystem()
          setManifest(imported.manifest)
          setNotes(imported.notes)
        }
        await refreshKeys()
        setBackups(await listBackups())
        setOnePassword(await onePasswordState())
      } catch (error) {
        setFatal((error as Error).message)
      }
    })()
  }, [refreshKeys])

  useEffect(() => {
    if (!manifest) return
    void planFiles(manifest).then(setPlan, (error: unknown) => setFatal((error as Error).message))
  }, [manifest])

  const runDoctor = useCallback(async () => {
    if (!manifest) return
    mark('doctor', true)
    try {
      setChecks(await runChecks(manifest))
    } catch (error) {
      setFatal((error as Error).message)
    } finally {
      mark('doctor', false)
    }
  }, [manifest])

  useEffect(() => {
    if (manifest) void runDoctor()
    // Only on first load: re-running on every edit would hammer the network.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manifest === undefined])

  const runScan = useCallback(async () => {
    mark('scan', true)
    setScanError(undefined)
    try {
      setScan(await scanRepos())
    } catch (error) {
      setScanError((error as Error).message)
    } finally {
      mark('scan', false)
    }
  }, [])

  /** Saving and writing are one action: a saved-but-unapplied manifest would
   * describe a setup that is not the one in force. */
  const apply = useCallback(async () => {
    if (!manifest || !plan) return
    mark('apply', true)
    setApplyError(undefined)
    setOutcome(undefined)
    try {
      await saveManifest(manifest)
      setOutcome(await applyPlan(plan, { removeOrphans }))
      setBackups(await listBackups())
      setPlan(await planFiles(manifest))
      void runDoctor()
    } catch (error) {
      setApplyError((error as Error).message)
    } finally {
      mark('apply', false)
    }
  }, [manifest, plan, removeOrphans, runDoctor])

  const restore = useCallback(async (id: string) => {
    mark('apply', true)
    setApplyError(undefined)
    setOutcome(undefined)
    try {
      await restoreBackup(id)
      const reimported = await importFromSystem()
      setManifest(reimported.manifest)
      setNotes(reimported.notes)
      setBackups(await listBackups())
    } catch (error) {
      setApplyError((error as Error).message)
    } finally {
      mark('apply', false)
    }
  }, [])

  // Scanning, running the doctor and applying are all invisible to a screen
  // reader today: the button's own label flips from "Run checks" to
  // "Running…", which is a visual-only cue, and the four pieces of state
  // that hold how each of those finished (fatal, scanError, applyError,
  // outcome) only ever reach a <Notice> a sighted user happens to be
  // looking at. Busy takes priority over outcome, since a stale "wrote 3
  // files" from the last run shouldn't drown out "running" for the current
  // one; errors take priority over the quiet success case for the same
  // reason. Nothing here invents new state — it is all state this component
  // already tracks for the visual UI, just also handed to one live region.
  //
  // `note` slots in right after busy: it is set by a view in direct response
  // to something the user just clicked (removed a rule, asked to undo,
  // opened a restore's confirm step), so it is always more current than a
  // leftover fatal/apply/scan error or outcome from some earlier action —
  // but a genuinely in-progress operation still wins, since that's the one
  // thing actually happening right now.
  const announcement = busy['scan']
    ? 'Scanning repositories…'
    : busy['doctor']
      ? 'Running diagnostics…'
      : busy['apply']
        ? 'Writing changes…'
        : note
          ? note
          : fatal
            ? `Failed to load: ${fatal}`
            : applyError
              ? `Apply failed: ${applyError}`
              : scanError
                ? `Scan failed: ${scanError}`
                : outcome
                  ? `Wrote ${outcome.written.length} file${outcome.written.length === 1 ? '' : 's'}${
                      outcome.removed.length > 0 ? `, removed ${outcome.removed.length}` : ''
                    }.`
                  : ''

  const changed = plan?.files.filter((file) => file.changed).length ?? 0
  const failing = checks.filter((check) => check.status === 'fail').length

  // Mirrors the disabled condition on ChangesView's own Apply button exactly
  // — duplicated rather than threaded through as a prop, because this is the
  // one place outside that view that needs to know it, to decide whether ⌘↩
  // is allowed to fire a write. Apply is never triggered from a screen other
  // than Changes, no matter what the keyboard says.
  const applyDisabled = (busy['apply'] ?? false) || changed === 0 || (plan?.blockers.length ?? 0) > 0

  const badge = (id: Tab): DockEntry['badge'] => {
    if (id === 'repos' && scan && scan.rows.length > 0) return { value: scan.rows.length }
    if (id === 'doctor' && failing > 0) return { value: failing }
    if (id === 'changes' && changed > 0) return { value: changed, accent: true }
    return undefined
  }

  const dockItems: DockEntry[] = NAV.map((item) => {
    const count = badge(item.id)
    return { id: item.id, label: item.label, icon: item.icon, ...(count ? { badge: count } : {}) }
  })

  // The titlebar's hairline is the only thing this still needs to decide;
  // Dock has its own scroll listener on this same element for its own
  // reasons (re-measuring whether it's sitting on top of anything).
  const handleScroll = (event: UIEvent<HTMLElement>): void => {
    setLifted(event.currentTarget.scrollTop > 1)
  }

  // The only keyboard shortcuts in the app, all in one listener rather than
  // scattered across views, since every one of them is about the shell —
  // which tab is showing, what the open editor is doing — rather than
  // anything a view owns. A macOS-only app can lean on metaKey without
  // worrying about Windows/Linux users who'd expect Ctrl instead.
  //
  // Typing is the one thing allowed to swallow all but Escape: ⌘1 firing
  // while someone is midway through typing "15" into a port field would be
  // absurd, but Escape backing out of whatever they're typing is exactly
  // what it's for everywhere else on the platform, so it has to work from
  // inside a field too.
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
        setTab(destination.id)
        return
      }

      if (event.metaKey && event.key === 'Enter') {
        if (tab !== 'changes' || applyDisabled) return
        event.preventDefault()
        void apply()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [editing, tab, applyDisabled, apply])

  return (
    <>
      {/* The one aria-live region in the app. It has to exist on every render
          rather than being mounted only while something is happening: a live
          region that appears at the same moment its first message does is
          exactly the race that makes some screen readers miss the first
          announcement. Polite, not assertive — none of this is worth
          interrupting whatever the user is already doing to hear. */}
      <div aria-live="polite" role="status" className="visually-hidden">
        {announcement}
      </div>

      <header className={lifted ? 'titlebar lifted' : 'titlebar'} data-tauri-drag-region>
        <h1 className="titlebar-title">{NAV.find((item) => item.id === tab)?.label}</h1>
        <div className="toolbar" ref={setSlot} />
      </header>

      <main ref={mainRef} onScroll={handleScroll}>
        <ToolbarSlot.Provider value={slot}>
          {fatal ? <Notice kind="fail">{fatal}</Notice> : null}

          {!manifest ? (
            <p className="empty">loading…</p>
          ) : tab === 'folders' ? (
            <FoldersView
              manifest={manifest}
              checks={checks}
              notes={notes}
              validate={(candidate) => validateManifest(candidate).errors}
              onChange={setManifest}
              editing={editing}
              onEditingChange={setEditing}
              onAnnounce={announce}
            />
          ) : tab === 'keys' ? (
            <KeysView
              manifest={manifest}
              agent={agent}
              disk={disk}
              onePassword={onePassword}
              onChange={setManifest}
              onRefresh={() => void refreshKeys()}
              onAnnounce={announce}
            />
          ) : tab === 'repos' ? (
            <ReposView
              scan={scan}
              error={scanError}
              onRescan={() => void runScan()}
              busy={busy['scan'] ?? false}
            />
          ) : tab === 'doctor' ? (
            <DoctorView
              checks={checks}
              onRun={() => void runDoctor()}
              busy={busy['doctor'] ?? false}
            />
          ) : (
            <ChangesView
              plan={plan}
              backups={backups}
              outcome={outcome}
              error={applyError}
              applying={busy['apply'] ?? false}
              removeOrphans={removeOrphans}
              onToggleOrphans={setRemoveOrphans}
              onApply={() => void apply()}
              onRestore={(id) => void restore(id)}
              onAnnounce={announce}
            />
          )}
        </ToolbarSlot.Provider>
      </main>

      <Dock
        items={dockItems}
        active={tab}
        onSelect={(id) => setTab(id as Tab)}
        mainRef={mainRef}
      />
    </>
  )
}
