import { useState, type ReactNode } from 'react'
import type { ApplyOutcome, BackupIndex, FilePlan, GeneratePlan } from '@shared/types'
import { Icon } from '../icons'
import { Card, Diff, Empty, Notice, Rows, short, Switch, Toolbar } from '../ui'

/**
 * F18: a plain-language lead for the file list, built only from what
 * `GeneratePlan`/`FilePlan` (src/shared/types.ts) actually contain — a
 * count of changed files, how many of those are confined to the region
 * between markers versus rewritten whole, and whether anything is being
 * removed, which in this plan means leftover identity files (`orphans`),
 * the only "removal" concept `GeneratePlan` carries. Nothing here is
 * inferred from the diff text itself: every number comes straight off the
 * plan Apply is about to act on.
 */
function summarizePlan(plan: GeneratePlan, changed: FilePlan[]): string {
  const confined = changed.filter((file) => file.confined).length
  const whole = changed.length - confined
  const parts: string[] = []
  if (confined > 0) parts.push(`${confined} confined to the region between markers`)
  if (whole > 0) parts.push(`${whole} replaced outright`)

  const fileWord = changed.length === 1 ? 'file' : 'files'
  let summary = `${changed.length} ${fileWord} will change`
  if (parts.length > 0) summary += ` — ${parts.join(', ')}`
  summary += '.'

  summary +=
    plan.orphans.length > 0
      ? ` ${plan.orphans.length} leftover identity file${plan.orphans.length === 1 ? '' : 's'} can also be removed, below.`
      : ' Nothing is being removed.'

  return summary
}

/**
 * F18: `createTwoFilesPatch` (src/lib/apply.ts) always opens a diff with an
 * `Index: <path>` line and a row of `=` characters — borrowed from `diff
 * -u`'s multi-file format, where those two lines are how you tell one
 * file's hunk apart from the next in a combined stream. Every diff here
 * already sits under its own summary row naming the same path, so the two
 * lines are pure repetition. Stripped here, in the view, rather than in
 * `src/lib/` — the diff string itself is unchanged, since `apply-test`'s
 * terminal harness and everything else that reads `FilePlan.diff` still
 * needs the untouched version.
 */
function stripDiffHeader(diff: string): string {
  return diff.replace(/^Index: [^\n]*\n=+\n/, '')
}

export function ChangesView({
  plan,
  backups,
  outcome,
  error,
  applying,
  removeOrphans,
  onToggleOrphans,
  onApply,
  onRestore,
  onAnnounce
}: {
  plan: GeneratePlan | undefined
  backups: BackupIndex[]
  outcome: ApplyOutcome | undefined
  error: string | undefined
  applying: boolean
  removeOrphans: boolean
  onToggleOrphans: (value: boolean) => void
  onApply: () => void
  onRestore: (id: string) => void
  onAnnounce: (message: string) => void
}): ReactNode {
  const changed = plan?.files.filter((file) => file.changed) ?? []

  // F18: which files' diffs are expanded, tracked here instead of left to
  // each <details> to manage on its own — that's what lets "Expand all" /
  // "Collapse all" act on all seven at once rather than requiring seven
  // individual clicks. A plain Set of paths rather than one "all open"
  // flag, because a file toggled open or shut by hand (clicking its own
  // summary) has to be reflected individually too; the <details> below is
  // a controlled component precisely so that single click and the two
  // bulk buttons stay in sync with each other.
  const [openFiles, setOpenFiles] = useState<Set<string>>(new Set())

  // Which backup, if any, is mid-confirmation. One click on a backup's
  // "Restore" only opens this; a second, separate click on the button that
  // appears below actually calls onRestore. One click rewriting the four
  // live files this app manages is exactly the kind of action that needs a
  // second look before it happens, unlike a rule or a key, which Undo can
  // cheaply reverse after the fact.
  const [pendingRestoreId, setPendingRestoreId] = useState<string>()

  const confirmRestore = (backup: BackupIndex): void => {
    setPendingRestoreId(backup.id)
    onAnnounce(
      `Confirm restoring the backup from ${new Date(backup.when).toLocaleString()}. This rewrites ${backup.entries.length} file(s). Restore to continue, or Cancel.`
    )
  }

  return (
    <>
      <Toolbar>
        <button
          className="btn accent"
          disabled={applying || changed.length === 0 || (plan?.blockers.length ?? 0) > 0}
          onClick={onApply}
        >
          <Icon name="check" size={15} />
          {applying ? 'Writing…' : 'Apply'}
        </button>
      </Toolbar>

      {error ? <Notice kind="fail">{error}</Notice> : null}
      {outcome ? (
        <Notice kind="ok">
          Wrote {outcome.written.length} file(s)
          {outcome.removed.length > 0 ? `, removed ${outcome.removed.length}` : ''}. Backup{' '}
          <span className="mono">{outcome.backupId}</span>.
        </Notice>
      ) : null}
      {plan && plan.blockers.length > 0 ? (
        <Notice kind="fail">
          <strong>Blocked — nothing can be written.</strong>
          <ul style={{ margin: '5px 0 0', paddingLeft: 16 }}>
            {plan.blockers.map((blocker) => (
              <li key={blocker} className="mono">
                {blocker}
              </li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <Card
        title="Files"
        icon="pencil"
        sub={`${changed.length} of ${plan?.files.length ?? 0}`}
        action={
          changed.length > 1 ? (
            <div className="toolbar">
              <button
                className="btn ghost sm"
                onClick={() => setOpenFiles(new Set(changed.map((file) => file.path)))}
              >
                Expand all
              </button>
              <button className="btn ghost sm" onClick={() => setOpenFiles(new Set())}>
                Collapse all
              </button>
            </div>
          ) : null
        }
      >
        {plan === undefined ? (
          <Empty>Comparing your settings against what's on disk…</Empty>
        ) : changed.length === 0 ? (
          <Empty>Everything on disk already matches your settings.</Empty>
        ) : (
          <>
            <div className="card-body">
              <p className="dim" style={{ margin: 0 }}>
                {summarizePlan(plan, changed)}
              </p>
            </div>
            {changed.map((file) => (
              <details
                className="file"
                key={file.path}
                open={openFiles.has(file.path)}
                onToggle={(event) => {
                  const isOpen = event.currentTarget.open
                  setOpenFiles((current) => {
                    const next = new Set(current)
                    if (isOpen) next.add(file.path)
                    else next.delete(file.path)
                    return next
                  })
                }}
              >
                <summary>
                  <Icon name="pencil" size={15} />
                  <span className="mono grow">{short(file.path)}</span>
                  {file.absorbed.length > 0 ? (
                    <span className="chip">absorbs {file.absorbed.length}</span>
                  ) : null}
                  <span className="chip">{file.confined ? 'between markers' : 'whole file'}</span>
                </summary>
                {file.absorbed.length > 0 ? (
                  <div className="card-body faint">
                    Hand-written blocks pulled into the managed region:{' '}
                    <span className="mono">{file.absorbed.join(', ')}</span>. Your comments stay
                    where they are.
                  </div>
                ) : null}
                <Diff text={stripDiffHeader(file.diff)} />
              </details>
            ))}
          </>
        )}
      </Card>

      {plan && plan.orphans.length > 0 ? (
        <Card title="Leftover identity files" icon="trash" sub={`${plan.orphans.length}`}>
          <div className="card-body">
            <p className="faint" style={{ marginTop: 0 }}>
              No rule points at these any more. Harmless, since nothing includes them, but a stale
              one re-referenced by hand would quietly bring a rule back.
            </p>
            <div className="mono dim" style={{ marginBottom: 10 }}>
              {plan.orphans.join('\n')}
            </div>
            <Switch checked={removeOrphans} onChange={onToggleOrphans}>
              delete them when applying
            </Switch>
          </div>
        </Card>
      ) : null}

      {backups.length > 0 ? (
        <Card title="Backups" icon="history" sub="newest first">
          <Rows>
            {backups.map((backup) => {
              const confirming = pendingRestoreId === backup.id
              return (
                <div key={backup.id}>
                  <div className="row">
                    <Icon name="history" size={16} />
                    <div className="grow">
                      <div>
                        {new Date(backup.when).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short'
                        })}{' '}
                        · {backup.entries.length} file(s)
                      </div>
                      <div className="faint mono">{backup.id}</div>
                    </div>
                    <button
                      className="btn sm"
                      disabled={applying}
                      onClick={() => confirmRestore(backup)}
                    >
                      <Icon name="refresh" size={15} />
                      Restore
                    </button>
                  </div>

                  {confirming ? (
                    <div className="card-body">
                      <p className="faint" style={{ marginTop: 0 }}>
                        Rewrites these files with what this backup captured, in place of what's
                        there now:
                      </p>
                      <div className="mono dim" style={{ marginBottom: 10 }}>
                        {backup.entries
                          .map(
                            (entry) =>
                              short(entry.path) +
                              (entry.existed ? '' : ' (did not exist — will be deleted again)')
                          )
                          .join('\n')}
                      </div>
                      <div className="toolbar">
                        <button
                          className="btn primary"
                          disabled={applying}
                          onClick={() => {
                            setPendingRestoreId(undefined)
                            onRestore(backup.id)
                          }}
                        >
                          <Icon name="check" size={15} />
                          Restore — overwrite {backup.entries.length} file(s)
                        </button>
                        <button
                          className="btn ghost"
                          onClick={() => setPendingRestoreId(undefined)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </Rows>
        </Card>
      ) : null}
    </>
  )
}
