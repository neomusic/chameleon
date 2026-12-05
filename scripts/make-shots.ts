/**
 * Renders the README screenshots.
 *
 * They are built from the app's own stylesheet with invented data, not
 * captured from a running window: WebKit renders the same CSS the app ships,
 * so the result matches, and nobody's real accounts end up in the repo.
 *
 *   npm run shots
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const WINDOW = { width: 960, height: 700 }
/** Breathing room kept around the window in the final image, in CSS px. */
const MARGIN = 26
/**
 * qlmanage renders HTML in a 1024×1024 CSS-pixel viewport and then scales the
 * result to the size you ask for — measured, not assumed. Matching the page to
 * that viewport is what makes the output exact instead of cropped guesswork.
 */
const CANVAS = 1024
const OUTPUT = 1600

const css = readFileSync('src/app/styles.css', 'utf8')

const iconDir = 'node_modules/@boxicons/core/svg'
const inner = (svg: string): string => /<svg[^>]*>([\s\S]*)<\/svg>/.exec(svg)?.[1] ?? ''

function icon(name: string, size = 18, accent = false): string {
  const basic = inner(readFileSync(join(iconDir, 'basic', `${name}.svg`), 'utf8'))
  const filled = inner(readFileSync(join(iconDir, 'filled', `${name}.svg`), 'utf8'))
  return `<svg class="icon${accent ? ' accent' : ''}" width="${size}" height="${size}" viewBox="0 0 24 24"><g class="icon-back">${filled}</g><g class="icon-front">${basic}</g></svg>`
}

const dock = (active: string): string => {
  const items: [string, string, string, string][] = [
    ['folders', 'bx-folder', '', ''],
    ['keys', 'bx-key', '', ''],
    ['repos', 'bx-git-branch', '6', ''],
    ['shield', 'bx-check-shield', '2', ''],
    ['changes', 'bx-pencil', '4', 'accent']
  ]
  // The magnified item stands in for "the pointer is here", so these two
  // numbers have to track Dock.tsx's `magnified` and the top of its
  // `glyphScale` range or the README stops showing what the app does. No
  // explicit height on the nav either: letting its padding size it is the
  // whole point of the symmetric padding in the stylesheet, and pinning a
  // height here would hide it.
  return `<div class="dock-wrap"><nav class="dock">${items
    .map(([id, glyph, badge, accent]) => {
      const on = id === active
      const size = on ? 57 : 46
      return `<button class="dock-item" aria-current="${String(on)}" style="width:${size}px;height:${size}px">
        <span class="dock-glyph" style="transform:scale(${on ? 1.175 : 1})">${icon(glyph, 20)}</span>
        ${badge ? `<span class="dock-badge${accent ? ' accent' : ''}">${badge}</span>` : ''}
        <span class="dock-dot"></span>
      </button>`
    })
    .join('')}</nav></div>`
}

/**
 * The window, with its own toolbar. The traffic lights are drawn here rather
 * than by the system, at the position `trafficLightPosition` puts them: 12pt
 * circles on a 20pt pitch, centred on the toolbar.
 */
const page = (body: string, active: string, title: string, action: string): string => `<!doctype html>
<html><head><meta charset="utf-8"><style>
${css}
html,body{margin:0;padding:0;width:${CANVAS}px;height:${CANVAS}px}
.canvas{width:${CANVAS}px;height:${CANVAS}px;background:radial-gradient(120% 90% at 50% 0%,#141132,#07070e 60%);
  display:flex;align-items:center;justify-content:center}
.shot{width:${WINDOW.width}px;height:${WINDOW.height}px;border-radius:14px;overflow:hidden;position:relative;
  background:var(--surface-0);box-shadow:0 36px 80px -18px #000000d9,0 0 0 1px #ffffff1a}
.shot .titlebar{position:absolute}
.lights{position:absolute;left:14px;top:calc(var(--titlebar) / 2 - 6px);display:flex;gap:8px}
.lights i{width:12px;height:12px;border-radius:50%;display:block}
.shot main{width:100%;height:100%;overflow:hidden}
.dock-wrap{position:absolute}
</style>
</head>
<body><div class="canvas"><div class="shot">
  <header class="titlebar lifted">
    <span class="lights"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i></span>
    <h1 class="titlebar-title">${title}</h1>
    <div class="toolbar">${action}</div>
  </header>
  <main>${body}</main>
  ${dock(active)}
</div></div></body></html>`

const rule = (
  folder: string,
  who: string,
  key: string | null,
  status: string,
  extra = ''
): string => `
<section class="card"><div class="row">
  ${icon('bx-folder', 17)}
  <div class="grow">
    <div class="mono">${folder}${extra ? `<span class="faint"> · ${extra}</span>` : ''}</div>
    <div class="dim" style="margin-top:2px">${who}</div>
  </div>
  <span class="chip ${key ? 'key' : 'none'}">${icon('bx-key', 13)}${key ?? 'no key'}</span>
  <span class="chip ${status}">${icon(status === 'ok' ? 'bx-check' : status === 'fail' ? 'bx-alert-circle' : 'bx-alert-triangle', 13)}${status}</span>
  <button class="btn ghost sm">${icon('bx-pencil', 15)}</button>
  <button class="btn ghost sm">${icon('bx-trash', 15)}</button>
</div></section>`

const SHOTS: Record<string, { active: string; title: string; action: string; body: string }> = {
  folders: {
    active: 'folders',
    title: 'Folders',
    action: `<button class="btn accent">${icon('bx-plus', 15)}Add folder</button>`,
    body: `
    <section class="card"><header class="card-head">${icon('bx-cog', 16)}<h2>Everywhere else</h2><span class="sub">folders no rule covers</span></header>
      <div class="card-body"><div class="field">
        <div class="field-label label">Behaviour</div>
        <div class="field-control">
          <div class="segmented"><button>Refuse to commit</button><button aria-pressed="true">Use a rule</button></div>
          <select style="max-width:360px"><option>personal — mara@bellini.dev</option></select>
          <span class="faint">Any repository without a more specific rule commits as mara@bellini.dev.</span>
        </div>
      </div></div>
    </section>
    <p class="eyebrow">Rules · 4 · last match wins</p>
    ${rule('~', 'Mara Bellini · mara@bellini.dev', 'Personal — GitHub', 'ok', 'everything else')}
    ${rule('~/dev/acme/', 'Mara Bellini · m.bellini@acme.io', 'Acme — GitLab', 'ok')}
    ${rule('~/dev/acme/legacy/', 'Mara Bellini · m.bellini@acme.io', 'Acme — legacy', 'warn')}
    ${rule('~/dev/oss/', 'mbellini · 184032-mbellini@users.noreply.github.com', 'Personal — GitHub', 'ok')}`
  },

  keys: {
    active: 'keys',
    title: 'Keys',
    action: '',
    body: `
    <section class="card"><header class="card-head">${icon('bx-key', 16)}<h2>Imported</h2><span class="sub">3 in use here</span></header>
      <div class="rows">
        ${[
          ['Personal — GitHub', 'SHA256:2vQ1pKx9mR4tLbN7yHcU0wZeA3sXfD8jGqV5oIrTnMk', '1Password', 'personal, oss'],
          ['Acme — GitLab', 'SHA256:7hTzR2bWnKpQ4vXsE9yJmL0cFaUdO6gN8iBxZtVrHkY', '1Password', 'acme'],
          ['Acme — legacy', 'SHA256:QmN3dVxK8sPwT1yLbZ5cRfJ7aHeU2oG9iXtDnMkVrBq', 'on disk', 'unused']
        ]
          .map(
            ([label, fp, src, used]) => `<div class="row">${icon('bx-key', 17, true)}
            <div class="grow"><div>${label}</div><div class="faint mono wrap">${fp}</div></div>
            <span class="chip">${src}</span>
            <span class="chip ${used === 'unused' ? 'none' : 'key'}">${used}</span>
            <button class="btn ghost sm">${icon('bx-trash', 15)}</button></div>`
          )
          .join('')}
      </div>
    </section>
    <section class="card"><header class="card-head">${icon('bx-archive-arrow-down', 16)}<h2>Available in your agent</h2><span class="sub">4 not imported</span>
      <span style="margin-left:auto"><button class="btn ghost sm">${icon('bx-refresh-ccw-alt', 15)}Refresh</button></span></header>
      <div class="rows">
        ${[
          ['Home server', 'ssh-ed25519 · SHA256:Lp9XcV2nQ8rTzK4wYbE7mJ0sHdU3aGfO6iNxZtRvBkM'],
          ['Hetzner box', 'ssh-ed25519 · SHA256:Rk4TnX7bW2sQpL9yZcJ5vHaE0dU8gM3oIfNxVtDrBqK'],
          ['Raspberry Pi', 'ssh-rsa · SHA256:Zt8KpR3nM6wQxV1yLbC9sJfA5eHdU2oG7iNrXkVmTqB'],
          ['Old laptop', 'ssh-rsa · SHA256:Wq2NmK9tR5xZcP8vYbL3sJhA7eFdU1oG4iTrXkVnBpM']
        ]
          .map(
            ([label, fp]) => `<div class="row">${icon('bx-key', 17)}
            <div class="grow"><div>${label}</div><div class="faint mono wrap">${fp}</div></div>
            <button class="btn sm">${icon('bx-plus', 15)}Import</button></div>`
          )
          .join('')}
      </div>
    </section>`
  },

  doctor: {
    active: 'shield',
    title: 'Doctor',
    action: `<button class="btn">${icon('bx-refresh-ccw-alt', 15)}Run checks</button>`,
    body: `
    <section class="card"><header class="card-head">${icon('bx-check-shield', 16)}<h2>Failing</h2><span class="sub">wrong right now</span></header>
      <div class="rows">
        <div class="row top"><span class="chip fail">${icon('bx-alert-circle', 13)}</span>
          <div class="grow"><div><span class="faint mono">personal · </span>Key registered for signing</div>
          <div class="dim wrap">not a signing key: signed commits will show as Unverified</div>
          <div class="faint wrap">→ GitHub → Settings → SSH and GPG keys → New SSH key, type "Signing Key".</div></div></div>
        <div class="row top"><span class="chip fail">${icon('bx-alert-circle', 13)}</span>
          <div class="grow"><div><span class="faint mono">acme-legacy · </span>Key is served by the agent</div>
          <div class="dim wrap">not offered (vaults enabled: Private, Work)</div>
          <div class="faint wrap">→ Enable the "Clients" vault from the Keys tab.</div></div></div>
      </div>
    </section>
    <section class="card"><header class="card-head">${icon('bx-check-shield', 16)}<h2>Passing</h2><span class="sub">9</span></header>
      <div class="rows">
        ${[
          ['personal', 'Alias authenticates', 'authenticated as mbellini'],
          ['personal', 'Offers one key only', '~/.ssh/id_personal_github.pub, IdentitiesOnly yes'],
          ['', 'github.com refuses canonical URLs', 'Permission denied (publickey), as intended'],
          ['acme', 'Folder resolves to this rule', "git and Tower's git both agree in ~/dev/acme/billing"]
        ]
          .map(
            ([scope, title, detail]) => `<div class="row top"><span class="chip ok">${icon('bx-check', 13)}</span>
            <div class="grow"><div>${scope ? `<span class="faint mono">${scope} · </span>` : ''}${title}</div>
            <div class="dim wrap">${detail}</div></div></div>`
          )
          .join('')}
      </div>
    </section>`
  },

  changes: {
    active: 'changes',
    title: 'Changes',
    action: `<button class="btn accent">${icon('bx-check', 15)}Apply</button>`,
    body: `
    <section class="card"><header class="card-head">${icon('bx-pencil', 16)}<h2>Files</h2><span class="sub">4 of 7</span></header>
      <details class="file" open><summary>${icon('bx-pencil', 15)}
        <span class="mono grow">~/.ssh/config</span>
        <span class="chip">absorbs 2</span><span class="chip">between markers</span></summary>
        <pre class="diff"><span class="hunk">@@ -18,6 +18,24 @@</span>
 Include ~/.orbstack/ssh/config

<span class="add">+# &gt;&gt;&gt; chameleon:begin - generated, do not edit by hand &gt;&gt;&gt;</span>
<span class="add">+# acme — m.bellini@acme.io</span>
<span class="add">+# ~/dev/acme</span>
<span class="add">+Host gitlab-acme</span>
<span class="add">+    HostName gitlab.com</span>
<span class="add">+    User git</span>
<span class="add">+    IdentityFile ~/.ssh/id_acme_gitlab.pub</span>
<span class="add">+    IdentitiesOnly yes</span>
<span class="add">+    IdentityAgent "~/Library/Group Containers/2BUA8C4S2C.com.1password/t/agent.sock"</span>
<span class="add">+# &lt;&lt;&lt; chameleon:end &lt;&lt;&lt;</span>

 Host *
   IdentityAgent "~/Library/Group Containers/…/agent.sock"</pre>
      </details>
      <details class="file"><summary>${icon('bx-pencil', 15)}
        <span class="mono grow">~/.gitconfig</span><span class="chip">between markers</span></summary></details>
      <details class="file"><summary>${icon('bx-pencil', 15)}
        <span class="mono grow">~/.config/git/ident-acme.gitconfig</span><span class="chip">whole file</span></summary></details>
    </section>
    <section class="card"><header class="card-head">${icon('bx-history', 16)}<h2>Backups</h2><span class="sub">newest first</span></header>
      <div class="rows">
        <div class="row">${icon('bx-history', 16)}
          <div class="grow"><div class="mono">20260221-184210</div><div class="faint">21 Feb 2026, 18:42 · 5 file(s)</div></div>
          <button class="btn sm">${icon('bx-refresh-ccw-alt', 15)}Restore</button></div>
      </div>
    </section>`
  }
}

const work = 'docs/.work'
rmSync(work, { recursive: true, force: true })
mkdirSync(work, { recursive: true })
mkdirSync('docs', { recursive: true })

for (const [name, shot] of Object.entries(SHOTS)) {
  const html = join(work, `${name}.html`)
  writeFileSync(html, page(shot.body, shot.active, shot.title, shot.action))
  execFileSync('qlmanage', ['-t', '-s', String(OUTPUT), '-o', work, html], { stdio: 'ignore' })

  // Geometry is known now, so the backdrop can be trimmed to a tidy frame.
  const rendered = join(work, `${name}.html.png`)
  const scale = OUTPUT / CANVAS
  execFileSync(
    'sips',
    [
      '-c',
      String(Math.round((WINDOW.height + MARGIN * 2) * scale)),
      String(Math.round((WINDOW.width + MARGIN * 2) * scale)),
      rendered
    ],
    { stdio: 'ignore' }
  )
  copyFileSync(rendered, `docs/${name}.png`)
  console.log(`docs/${name}.png`)
}

rmSync(work, { recursive: true, force: true })
