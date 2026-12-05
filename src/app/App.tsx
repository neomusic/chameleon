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
import { FoldersView } from './views/FoldersView'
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
  const announcement = busy['scan']
    ? 'Scanning repositories…'
    : busy['doctor']
      ? 'Running diagnostics…'
      : busy['apply']
        ? 'Writing changes…'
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
            />
          ) : tab === 'keys' ? (
            <KeysView
              manifest={manifest}
              agent={agent}
              disk={disk}
              onePassword={onePassword}
              onChange={setManifest}
              onRefresh={() => void refreshKeys()}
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
