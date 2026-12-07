import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { applyPlan, listBackups, planFiles, restoreBackup } from '@lib/apply'
import { scanRepos } from '@lib/cli'
import { runChecks } from '@lib/diagnostics'
import { importFromSystem } from '@lib/import'
import { loadManifest, saveManifest } from '@lib/manifest'
import { listAgentKeys, listDiskKeys, onePasswordState } from '@lib/onepassword'
import { messageOf } from '@shared/message'
import type { Msg } from '@models/message'
import type { Manifest, Profile } from '@models/manifest'
import type { ApplyOutcome, BackupIndex, GeneratePlan } from '@models/apply'
import { CheckStatus, type Check } from '@models/checks'
import type { AgentKey, DiskKey } from '@models/keys'
import type { OnePasswordState } from '@models/onepassword'
import type { RepoScan } from '@models/repo'

export interface EditingState {
  index: number
  draft: Profile
}

interface AppStateValue {
  manifest: Manifest | undefined
  setManifest: (manifest: Manifest) => void
  notes: Msg[]
  checks: Check[]
  plan: GeneratePlan | undefined
  agent: AgentKey[]
  disk: DiskKey[]
  onePassword: OnePasswordState | undefined
  refreshKeys: () => void
  scan: RepoScan | undefined
  scanError: Msg | undefined
  runScan: () => void
  backups: BackupIndex[]
  outcome: ApplyOutcome | undefined
  applyError: Msg | undefined
  removeOrphans: boolean
  setRemoveOrphans: (value: boolean) => void
  apply: () => void
  restore: (id: string) => void
  checksBusy: boolean
  runDoctor: () => void
  fatal: Msg | undefined
  busy: Record<string, boolean>
  editing: EditingState | undefined
  setEditing: (editing: EditingState | undefined) => void
  announce: (msg: Msg) => void
  announcement: Msg | undefined
  changed: number
  failing: number
  applyDisabled: boolean
}

const AppStateContext = createContext<AppStateValue | null>(null)

export const useAppState = (): AppStateValue => {
  const value = useContext(AppStateContext)
  if (!value) throw new Error('useAppState() called outside AppStateProvider')
  return value
}

export const AppStateProvider = ({ children }: { children: ReactNode }): ReactNode => {
  const [note, setNote] = useState<Msg>()
  const announce = useCallback((msg: Msg) => {
    setNote(msg)
    window.setTimeout(() => {
      setNote((current) => (current === msg ? undefined : current))
    }, 4000)
  }, [])

  const [manifest, setManifest] = useState<Manifest>()
  const [notes, setNotes] = useState<Msg[]>([])
  const [plan, setPlan] = useState<GeneratePlan>()
  const [checks, setChecks] = useState<Check[]>([])
  const [agent, setAgent] = useState<AgentKey[]>([])
  const [disk, setDisk] = useState<DiskKey[]>([])
  const [onePassword, setOnePassword] = useState<OnePasswordState>()
  const [scan, setScan] = useState<RepoScan>()
  const [scanError, setScanError] = useState<Msg>()
  const [backups, setBackups] = useState<BackupIndex[]>([])
  const [outcome, setOutcome] = useState<ApplyOutcome>()
  const [applyError, setApplyError] = useState<Msg>()
  const [removeOrphans, setRemoveOrphans] = useState(false)
  const [fatal, setFatal] = useState<Msg>()
  const [busy, setBusy] = useState<Record<string, boolean>>({})
  const [editing, setEditing] = useState<EditingState>()

  useEffect(() => {
    setNote(undefined)
  }, [fatal, applyError, scanError, outcome])

  const mark = (key: string, value: boolean): void =>
    setBusy((current) => ({ ...current, [key]: value }))

  const refreshKeys = useCallback(async () => {
    setAgent(await listAgentKeys())
    setDisk(await listDiskKeys())
  }, [])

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
        setFatal(messageOf(error))
      }
    })()
  }, [refreshKeys])

  useEffect(() => {
    if (!manifest) return
    void planFiles(manifest).then(setPlan, (error: unknown) => setFatal(messageOf(error)))
  }, [manifest])

  const runDoctor = useCallback(async () => {
    if (!manifest) return
    mark('doctor', true)
    try {
      setChecks(await runChecks(manifest))
    } catch (error) {
      setFatal(messageOf(error))
    } finally {
      mark('doctor', false)
    }
  }, [manifest])

  const doctorRan = useRef(false)
  useEffect(() => {
    if (!manifest || doctorRan.current) return
    doctorRan.current = true
    void runDoctor()
  }, [manifest, runDoctor])

  const runScan = useCallback(async () => {
    mark('scan', true)
    setScanError(undefined)
    try {
      setScan(await scanRepos())
    } catch (error) {
      setScanError(messageOf(error))
    } finally {
      mark('scan', false)
    }
  }, [])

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
      setApplyError(messageOf(error))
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
      setApplyError(messageOf(error))
    } finally {
      mark('apply', false)
    }
  }, [])

  const changed = plan?.files.filter((file) => file.changed).length ?? 0
  const failing = checks.filter((check) => check.status === CheckStatus.Fail).length
  const applyDisabled = (busy['apply'] ?? false) || changed === 0 || (plan?.blockers.length ?? 0) > 0

  const announcement: Msg | undefined = busy['scan']
    ? { id: 'app.announce.scanning' }
    : busy['doctor']
      ? { id: 'app.announce.runningDiagnostics' }
      : busy['apply']
        ? { id: 'app.announce.writing' }
        : note
          ? note
          : fatal
            ? { id: 'app.announce.loadFailed', values: { message: fatal } }
            : applyError
              ? { id: 'app.announce.applyFailed', values: { message: applyError } }
              : scanError
                ? { id: 'app.announce.scanFailed', values: { message: scanError } }
                : outcome
                  ? {
                      id: 'app.announce.wrote',
                      values: { written: outcome.written.length, removed: outcome.removed.length }
                    }
                  : undefined

  const value: AppStateValue = {
    manifest,
    setManifest,
    notes,
    checks,
    plan,
    agent,
    disk,
    onePassword,
    refreshKeys: () => void refreshKeys(),
    scan,
    scanError,
    runScan: () => void runScan(),
    backups,
    outcome,
    applyError,
    removeOrphans,
    setRemoveOrphans,
    apply: () => void apply(),
    restore: (id) => void restore(id),
    checksBusy: busy['doctor'] ?? false,
    runDoctor: () => void runDoctor(),
    fatal,
    busy,
    editing,
    setEditing,
    announce,
    announcement,
    changed,
    failing,
    applyDisabled
  }

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}
