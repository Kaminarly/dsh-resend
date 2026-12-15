/**
 * Seam ⑤b — the host-contract gate (spec §12, ticket 09).
 *
 * The gate asserts, in both directions, every host member this plugin reads,
 * against the INSTALLED app. A gate nobody has seen go red is not a gate, so every
 * "must fail" case here is proved against a fixture built from the contract table
 * itself (`test/helpers/host-contract.mjs`), while the table's CONTENT is proved
 * against the real installation on machines that have one — that is the only case
 * which can say the table matches the host rather than matching its own generator.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { resolveHostApp } from '../scripts/host-app.mjs'
import { APP_MANIFEST, CHAIN_SEAT_SUPPLY, ENTITIES, EXPORTS, MEMBER_FORMS, SLOT_CATALOG, contractFiles, emptyTableGroups, entityFiles, packageNameOf, packageOf, scopeMarkers } from '../scripts/host-contract.mjs'
import { RESURRECTION_SHAPES, hostFixture, splice, writeTree } from './helpers/host-contract.mjs'
import { writeAsar } from './helpers/asar.mjs'
import { rootDir, tmpDir } from './helpers/dsh.mjs'

const fixtureRoot = path.join(tmpDir, 'host-contract-fixtures')

/** Run the gate over an installation and capture its exit status and streams. */
function runGate(args = [], env = {}) {
  const result = spawnSync(process.execPath, ['scripts/check-host-contract.mjs', ...args], {
    cwd: rootDir,
    encoding: 'utf8',
    env: { ...withoutAppOverrides(process.env), ...env },
    timeout: 60_000,
  })
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

/** Drop any installation override the calling shell happens to carry. */
function withoutAppOverrides(env) {
  const copy = { ...env }
  delete copy.DSH_APP_ROOT
  delete copy.DSH_APP_ASAR
  return copy
}

/** The streams together, so a failure message says what the gate actually said. */
function output({ stdout, stderr }) {
  return `${stderr}\n${stdout}`
}

/**
 * Materialise a fixture installation under `name` and point the gate at it.
 * @param name - the fixture directory, unique per case.
 * @param files - app-relative path to text, from {@link hostFixture}.
 * @param args - extra gate arguments (e.g. `--plugin-root`).
 * @returns the gate's `{ status, stdout, stderr }`.
 */
function gateAgainst(name, files, args = []) {
  const dir = path.join(fixtureRoot, name)
  rmSync(dir, { recursive: true, force: true })
  writeTree(dir, files)
  return runGate(args, { DSH_APP_ROOT: dir })
}

/** The same installation packed into an `app.asar`, as a shipped Desktop has it. */
function gateAgainstPacked(name, files) {
  const archive = path.join(fixtureRoot, `${name}.asar`)
  rmSync(archive, { force: true })
  writeAsar(archive, files)
  return runGate([], { DSH_APP_ASAR: archive })
}

/** Every `"Entity.member"` the table asserts, in either direction. */
const PRESENT_MEMBERS = ENTITIES.flatMap((entry) => entry.present.map((member) => ({ entry, member })))
const ABSENT_MEMBERS = ENTITIES.flatMap((entry) => entry.absent.map((member) => ({ entry, member })))
const EXPORT_NAMES = EXPORTS.flatMap((entry) => entry.names.map((name) => ({ entry, name })))

/** Write a plugin-tree fixture inside `name/` and return that directory. */
function writePluginTree(name, files) {
  const root = path.join(fixtureRoot, name)
  rmSync(root, { recursive: true, force: true })
  return writeTree(root, files)
}

/** One file of the real plugin tree, for fixtures that must mirror it. */
const realFile = (relative) => readFileSync(path.join(rootDir, relative), 'utf8')

beforeAll(() => {
  rmSync(fixtureRoot, { recursive: true, force: true })
  mkdirSync(fixtureRoot, { recursive: true })
})

describe('check-host-contract: the table is §12’s table', () => {
  it('asserts every member §12 names, in the direction §12 names', () => {
    // Transcribed from §12 rather than read off the table, so this case fails when
    // the table drifts from the spec in either direction.
    const wants = [
      'Session.snapshotEvents present',
      'Session.eventAt present',
      'Session.append present',
      'Session.seq present',
      'Session.surface present',
      'SurfaceManager.nodes present',
      'SessionStore.get present',
      'SessionStore.flush present',
      'AgentRegistry.get present',
      'ReactLoopAgent.status present',
      'ReactLoopAgent.followup present',
      'TokenMeter.measure present',
      'TokenMeter.estimateMessage present',
      'SessionQueryEngine.readSession present',
      'JsonlSessionPersistence.open present',
      'JsonlSessionPersistence.stat present',
      'SessionProjectionRegistry.stateOf present',
      'SlotRegistry.inject present',
      'LocaleRuntime.register present',
      'UiConversation.events present',
      'ClientRemoteService.$mount present',
      'Session.events absent',
    ]
    const actual = new Set([
      ...PRESENT_MEMBERS.map(({ entry, member }) => `${entry.entity}.${member} present`),
      ...ABSENT_MEMBERS.map(({ entry, member }) => `${entry.entity}.${member} absent`),
    ])
    for (const want of wants) expect(actual, want).toContain(want)

    // The client services §12 names are asserted by the injection name the plugin
    // uses, not only by a member; and the two catalog entries are in the table.
    for (const service of ['slots', 'locale', 'uiConversation', 'remote']) {
      expect(ENTITIES.filter((entry) => entry.service === service).length, `ctx.${service} is injected by name`).toBeGreaterThan(0)
    }
    expect(SLOT_CATALOG.entries.map((entry) => entry.slot)).toEqual(['conversation.chat.node', 'conversation.chat.assistant-actions', 'settings.section'])
  })

  it('names only app-relative files, and opens nothing outside the installation', () => {
    const files = contractFiles()
    expect(files.length).toBeGreaterThan(20)
    for (const file of files) {
      expect(path.isAbsolute(file), file).toBe(false)
      expect(file.startsWith('..'), file).toBe(false)
      expect(file.includes('\\'), file).toBe(false)
    }
    // No network, no profile, no writes: §12's gate reads only.
    const gate = realFile('scripts/check-host-contract.mjs')
    for (const forbidden of ['fetch(', 'http.request', 'writeFileSync', 'appendFileSync', 'mkdirSync', 'DSH_HOME', 'rmSync']) {
      expect(gate, `the gate must not use ${forbidden}`).not.toContain(forbidden)
    }
  })

  it('covers every declaration shape §12 names, under the name the gate reports', () => {
    // The cases are data in the fixture helper and the spelling names are data in
    // the contract table, so the coupling is asserted rather than hoped: the two
    // sets must be EQUAL. A renamed form in `MEMBER_FORMS` would otherwise make
    // every resurrection case pass by asking for a string the gate can no longer
    // produce — and a new spelling with no case would be silently unexercised.
    const exercised = new Set(RESURRECTION_SHAPES.map(({ reportedAs }) => reportedAs))
    const everyAbsentForm = new Set(MEMBER_FORMS.filter(({ absent }) => absent).map(({ form }) => form))
    expect([...exercised].sort()).toEqual([...everyAbsentForm].sort())
    expect(exercised.size, 'no two cases report the same spelling').toBe(RESURRECTION_SHAPES.length)
  })

  it('refuses an emptied table instead of asserting nothing', () => {
    // The table is data, so a group that never got filled would erase every
    // assertion built from it — and the OK line would still print. §12: a
    // vacuously green gate is worse than no gate.
    expect(emptyTableGroups()).toEqual([])
    expect(emptyTableGroups({ entities: [], importedBindings: EXPORTS, catalogEntries: SLOT_CATALOG.entries, scopeMarkers: scopeMarkers() })).toEqual(['entities'])
    expect(emptyTableGroups({ entities: ENTITIES, importedBindings: [], catalogEntries: [], scopeMarkers: [] })).toEqual(['importedBindings', 'catalogEntries', 'scopeMarkers'])
    // One level down, where a table entry nobody finished is just as quiet.
    const nested = emptyTableGroups({
      entities: [{ entity: 'Session', present: [], absent: [] }],
      importedBindings: [{ file: 'f.js', names: [] }],
      catalogEntries: [{ slot: 's', standardProps: [] }],
      scopeMarkers: ['m'],
    })
    expect(nested).toEqual([
      'entities[0] (Session: no member and no service)',
      'importedBindings[0] (f.js: no binding name)',
      'catalogEntries[0] (s: no standardProp)',
    ])
    // A service-only entity declares no member on purpose (it is the shape of the
    // service, and its registration is the assertion), so it must not read empty.
    const serviceOnly = emptyTableGroups({ entities: [{ entity: 'SessionPersistence', service: 'sessionPersistence', present: [], absent: [] }], importedBindings: EXPORTS, catalogEntries: SLOT_CATALOG.entries, scopeMarkers: scopeMarkers() })
    expect(serviceOnly).toEqual([])
    // The gate is wired to the guard, not merely able to call it.
    expect(realFile('scripts/check-host-contract.mjs')).toContain('emptyTableGroups()')
  })

  it('pins the chain-seat supply table the 0.2.2-rc.1 renderer drift left', () => {
    // The host's user row now renders the chain seat through the kit binding,
    // and the plugin's shadow entry supplies the binding it cannot own. The
    // table is the shared spelling for both sides of that assertion.
    expect(CHAIN_SEAT_SUPPLY.slot).toBe('conversation.chat.node')
    expect(CHAIN_SEAT_SUPPLY.entryKey).toBe('user')
    expect(CHAIN_SEAT_SUPPLY.chainSlot).toBe('conversation.chat.user.before')
    expect(CHAIN_SEAT_SUPPLY.bindings).toEqual(['renderSlotChain', 'renderSlot'])
    expect(CHAIN_SEAT_SUPPLY.binding).toBe('renderSlotChain')
    expect(CHAIN_SEAT_SUPPLY.hostFile).toBe('node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js')
    // The gate is wired to the table, not merely able to call it.
    expect(realFile('scripts/check-host-contract.mjs')).toContain('CHAIN_SEAT_SUPPLY')
  })

  it('registers the 0.3.0-rc.2 moves on the new packages and entries', () => {
    // 0.3.0-rc.2 moved Session/SurfaceManager/SessionStore and foldSurface out
    // of dsh-session, and moved the client primitive values behind /client.
    // The table must name the surfaces the plugin actually imports.
    for (const entity of ['Session', 'SurfaceManager', 'SessionStore']) {
      const entries = ENTITIES.filter((entry) => entry.entity === entity)
      expect(entries.length, entity).toBeGreaterThan(0)
      // `Session` also names the client-side session object; the host package
      // move is about the rows that read the host entity.
      const hostEntries = entries.filter((entry) => !entry.file.includes('dsh-api-session-controller'))
      expect(hostEntries.length, entity).toBeGreaterThan(0)
      for (const entry of hostEntries) expect(entry.file, entity).toBe('node_modules/@deepseek-ai/dsh-session-store/lib/index.js')
    }
    const fold = EXPORTS.find((entry) => entry.names.includes('foldSurface'))
    expect(fold.file).toBe('node_modules/@deepseek-ai/dsh-session-store/lib/index.js')
    expect(fold.specifier).toBe('@deepseek-ai/dsh-session-store')
    expect(EXPORTS.some((entry) => entry.file === 'node_modules/@deepseek-ai/dsh-session/lib/index.js' && entry.names.includes('foldSurface'))).toBe(false)

    const primitives = EXPORTS.find((entry) => entry.specifier.includes('dsh-client-ui-primitives'))
    expect(primitives.file).toBe('node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/client.js')
    expect(primitives.specifier).toBe('@deepseek-ai/dsh-client-ui-primitives/client')
    // Names the plugin imports that the old entry omitted, plus the removed
    // rankByName that must not come back to the table.
    for (const name of ['Checkbox', 'FileTypeIcon', 'IconCheckOutlineRegular', 'IconShieldOutlineRegular', 'Modal']) {
      expect(primitives.names, name).toContain(name)
    }
    expect(primitives.names).not.toContain('rankByName')
  })
})

describe('check-host-contract: a well-formed host passes', () => {
  it('passes against a healthy installation, and counts what it asserted', () => {
    const result = gateAgainst('healthy', hostFixture())
    expect(result.status, output(result)).toBe(0)
    // Each count is reported separately, so a group that silently stops being
    // asserted cannot hide inside a total that still looks right.
    const standardProps = SLOT_CATALOG.entries.reduce((total, entry) => total + entry.standardProps.length, 0)
    const ownerProps = SLOT_CATALOG.entries.reduce((total, entry) => total + entry.ownerProps.length, 0)
    expect(result.stdout).toContain(`${PRESENT_MEMBERS.length} present and ${ABSENT_MEMBERS.length} absent member(s)`)
    expect(result.stdout).toContain(`${EXPORT_NAMES.length} imported binding(s)`)
    expect(result.stdout).toContain(`${SLOT_CATALOG.entries.length} catalog entry(ies) (${standardProps} standard, ${ownerProps} owner prop(s))`)
    // The imported-binding count is separate from the member count, so a package
    // whose names stopped being listed cannot be read as a member that passed.
    expect(result.stdout).not.toContain(`${PRESENT_MEMBERS.length + EXPORT_NAMES.length} present`)
  })

  it('passes against the same installation packed into an app.asar', () => {
    const result = gateAgainstPacked('packed-healthy', hostFixture())
    expect(result.status, output(result)).toBe(0)
    expect(result.stdout).toContain('packed app')
  })

  it('reads the 0.3.0-rc.2 compact backtick catalog and exports.X= tail', () => {
    const files = hostFixture()
    const compact = SLOT_CATALOG.entries
      .map(({ slot, kind, standardProps, ownerProps }) => {
        const owners = ownerProps.length > 0 ? `ownerProps:[\`interface Owner { ${ownerProps.join(': string, ')}: string }\`]` : 'ownerProps:[]'
        const props = standardProps.map((prop) => `\`${prop}: Prop\``).join(',')
        return `{key:\`${slot}\`,kind:\`${kind}\`,${owners},standardProps:[${props}],source:\`client/contract/slots.ts:1\`}`
      })
      .join(',')
    files[SLOT_CATALOG.file] = `const catalog=[${compact}];\n`

    const primitivesFile = 'node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/client.js'
    files[primitivesFile] = files[primitivesFile].replace(/export \{([^}]*)\};/, (_, names) => names.split(',').map((name) => {
      const binding = name.trim()
      return `exports.${binding}=${binding};`
    }).join(''))

    const result = gateAgainst('compact-backtick-host', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).not.toContain('DRIFT')
  })

  it('says which shape and which line satisfied each assertion, under --report', () => {
    const result = gateAgainst('reported', hostFixture(), ['--report'])
    expect(result.status, output(result)).toBe(0)
    expect(result.stdout).toMatch(/present snapshotEvents ….*\(method declaration\)/)
    expect(result.stdout).toMatch(/present seq ….*\(getter\)/)
    expect(result.stdout).toMatch(/present events ….*\(constructor assignment\)/)
    expect(result.stdout).toMatch(/present register ….*prototype bolt-on/)
    expect(result.stdout).toMatch(/scope marker .*dsh-session\/package\.json — @deepseek-ai\/dsh-session@/)
  })

  it('reads the client remote from the platform bundle when the classic file is gone', () => {
    // 0.2.1-rc.2 moved ClientRemoteService out of lib/client.js into
    // lib/client.browser.js: the gate resolves the entity from whichever
    // candidate the installation ships, and reports which one it read.
    const classic = 'node_modules/@deepseek-ai/dsh-api-gateway/lib/client.js'
    const result = gateAgainst('client-remote-moved', hostFixture({ omitFiles: [classic] }), ['--report'])
    expect(result.status, output(result)).toBe(0)
    expect(result.stdout).toContain('ClientRemoteService — node_modules/@deepseek-ai/dsh-api-gateway/lib/client.browser.js')
    expect(result.stdout).toMatch(/present \$mount ….*client\.browser\.js.*method declaration/)
  })

  it('treats an unknown option as a usage error rather than an ignored flag', () => {
    const { status, stderr } = runGate(['--allow-missing-members'])
    expect(status, stderr).toBe(2)
    expect(stderr).toContain('unknown option --allow-missing-members')
  })
})

describe('check-host-contract: a member the plugin reads cannot disappear quietly', () => {
  for (const { entry, member } of PRESENT_MEMBERS) {
    it(`reports drift (exit 0) when ${entry.entity}.${member} is undeclared`, () => {
      const result = gateAgainst(`present-${entry.entity}-${member}`, hostFixture({ omitMembers: [`${entry.entity}.${member}`] }))
      expect(result.status, output(result)).toBe(0)
      expect(result.stderr).toContain(`DRIFT PRESENT ${member} (${entry.file})`)
      expect(result.stderr).toContain(entry.entity)
      // Only that one finding is reported: a scoping bug would report its neighbours too.
      expect(result.stderr.match(/DRIFT PRESENT /g) ?? [], output(result)).toHaveLength(1)
    })
  }

  for (const { entry, name } of EXPORT_NAMES) {
    it(`reports drift (exit 0) when ${entry.file.split('/')[2]} stops exporting ${name}`, () => {
      const result = gateAgainst(`export-${name}`, hostFixture({ omitExports: [`${entry.file}#${name}`] }))
      expect(result.status, output(result)).toBe(0)
      expect(result.stderr).toContain(`DRIFT PRESENT export ${name} (${entry.file})`)
      expect(result.stderr).toContain('imports it by that name')
    })
  }

  it('reports drift when the exports map stops resolving the specifier to the file the table reads', () => {
    // The plugin imports the SPECIFIER, not the file: a package that repoints a
    // subpath leaves this table reading a module nothing loads, and the name
    // assertion above would stay green over a host half that cannot import.
    const entry = EXPORTS.find((candidate) => candidate.specifier.includes('/') && candidate.specifier !== packageNameOf(candidate.file))
    const pkg = packageOf(entry.file)
    const packageName = packageNameOf(entry.file)
    const subpath = `.${entry.specifier.slice(packageName.length)}`
    const result = gateAgainst('repointed-exports', hostFixture({ repointExports: { [pkg]: { [subpath]: './lib/somewhere-else.js' } } }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT import path moved: ${entry.specifier} resolves to lib/somewhere-else.js`)
    expect(result.stderr).toContain('the plugin imports the specifier, not the file')
  })
})

describe('check-host-contract: the resurrection alarms', () => {
  it('is green only because the member is really gone', () => {
    expect(ABSENT_MEMBERS.map(({ entry, member }) => `${entry.entity}.${member} absent`)).toContain('Session.events absent')
    expect(gateAgainst('alarm-healthy', hostFixture()).status).toBe(0)
  })

  for (const shape of RESURRECTION_SHAPES) {
    it(`reports drift (exit 0) when Session.events returns as a ${shape.label}`, () => {
      const result = gateAgainst(`resurrect-${shape.label.replace(/\s+/g, '-')}`, hostFixture({ resurrect: { 'Session.events': shape.label } }))
      expect(result.status, output(result)).toBe(0)
      expect(result.stderr).toContain('ABSENT events')
      expect(result.stderr, output(result)).toContain(`as a ${shape.reportedAs}`)
      expect(result.stderr).toMatch(/dsh-session-store\/lib\/index\.js:\d+/)
    })
  }

  it('reports drift when the client session controller grows a host write member', () => {
    const result = gateAgainst('resurrect-controller-write', hostFixture({ resurrect: { 'ClientSessions.append': 'method' } }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('ABSENT append (node_modules/@deepseek-ai/dsh-api-session-controller/lib/client.js')
    expect(result.stderr).toContain('ClientSessions')
  })

  it('does not fire on the client controller’s own event stream', () => {
    // The reverse assertion is entity-scoped: the client session object carries a
    // wire-event stream named `events`, which is not the host's legacy event view.
    // An alarm that can never be green is not an alarm.
    const controller = 'node_modules/@deepseek-ai/dsh-api-session-controller/lib/client.js'
    const files = hostFixture()
    files[controller] = splice(files[controller], '\tscope(id) {', '\tevents = new WireEventStream()\n\n\tscope(id) {', 'the client scope member')
    const result = gateAgainst('controller-events-ok', files)
    expect(result.status, output(result)).toBe(0)
  })

  it('accepts backtick service registrations as 0.3.0 client bundles write them', () => {
    const files = hostFixture()
    const file = 'node_modules/@deepseek-ai/dsh-token-meter/lib/index.js'
    files[file] = splice(files[file], 'super(ctx, "tokenMeter")', 'super(ctx, `tokenMeter`)', 'a backtick service registration')
    const result = gateAgainst('service-backtick', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).not.toContain('tokenMeter')
  })

  it('reports the chain seat as declared when the 0.3.0 chat source writes backticks', () => {
    const files = hostFixture()
    files[CHAIN_SEAT_SUPPLY.hostFile] = 'const children = {"conversation.chat.user.before":{kind:`chain`,scope:`session`}};\n'
    const result = gateAgainst('chain-seat-backtick', files, ['--report'])
    expect(result.status, output(result)).toBe(0)
    expect(result.stdout).toContain('chain seat conversation.chat.user.before is declared')
  })

  it('does not confuse two entities that share a member name', () => {
    // `events` is asserted ABSENT on the host's `Session` and PRESENT on the
    // client's `uiConversation`: the same word, two owners, and the scoping is
    // what lets both assertions be true at once.
    const result = gateAgainst('events-two-owners', hostFixture({ omitMembers: ['UiConversation.events'] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('PRESENT events')
    expect(result.stderr).not.toContain('ABSENT events')
  })

  it('is not fooled by a switch case that merely spells like a property', () => {
    // `case "append":` is a wire-event kind, not a member. Matching it would leave
    // the client-controller alarm permanently red on a healthy host.
    const controller = 'node_modules/@deepseek-ai/dsh-api-session-controller/lib/client.js'
    const files = hostFixture()
    files[controller] = splice(files[controller], '\tscope(id) {', '\tproject(change) {\n\t\tswitch (change.kind) {\n\t\t\tcase "append":\n\t\t\t\treturn change\n\t\t}\n\t}\n\n\tscope(id) {', 'a switch over wire kinds')
    expect(gateAgainst('switch-case-ok', files).status).toBe(0)
  })

  it('reads the entity by its whole name, not its suffix in a longer class', () => {
    // `ClientSession` ends with the name of the `Session` entity in the same file,
    // and the two are asserted in opposite directions for `append`. Without the
    // word boundary, the longer class would make the shorter entity's alarm red on
    // a host that is perfectly healthy.
    const controller = 'node_modules/@deepseek-ai/dsh-api-session-controller/lib/client.js'
    const nearMiss = `${hostFixture()[controller]}\nClientSession.prototype.append = function append() {}\n`
    const files = hostFixture()
    files[controller] = nearMiss
    expect(gateAgainst('suffix-near-miss', files).status).toBe(0)

    // The positive control: the entity's own prototype assignment is exactly what
    // the alarm is for.
    const real = hostFixture()
    real[controller] = `${hostFixture()[controller]}\nSession.prototype.append = function append() {}\n`
    const result = gateAgainst('suffix-real', real)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('ABSENT append')
    expect(result.stderr).toContain('as a prototype bolt-on')
  })
})

describe('check-host-contract: host drift is reported, not silently passed', () => {
  // A missing host member, a renamed class, a vanished scope marker — none of
  // these may vanish without a trace, but (per the maintainer's decision) they
  // REPORT drift and exit zero rather than failing the build, because the host
  // version churns and a moving installation must not keep the tree red.
  it('reports drift (exit 0) when a package manifest — a scope marker — is gone', () => {
    const marker = 'node_modules/@deepseek-ai/dsh-token-meter/package.json'
    const result = gateAgainst('marker-gone', hostFixture({ omitMarkers: [marker] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT scope marker missing: ${marker}`)
  })

  it('reports drift when the installed app has no manifest at all', () => {
    const files = hostFixture()
    delete files[APP_MANIFEST]
    const result = gateAgainst('app-manifest-gone', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT scope marker missing: ${APP_MANIFEST}`)
  })

  it('reports drift when a scope marker names a different package than its path', () => {
    const files = hostFixture()
    files['node_modules/@deepseek-ai/dsh-session/package.json'] = JSON.stringify({ name: 'some-other-package', version: '1.0.0' })
    const result = gateAgainst('marker-mismatch', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT scope marker node_modules/@deepseek-ai/dsh-session/package.json names some-other-package, not the package the contract reads from')
  })

  it('reports drift when a scope marker carries no version', () => {
    const files = hostFixture()
    files['node_modules/@deepseek-ai/dsh-session/package.json'] = JSON.stringify({ name: '@deepseek-ai/dsh-session' })
    const result = gateAgainst('marker-no-version', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT scope marker node_modules/@deepseek-ai/dsh-session/package.json has no version')
  })

  it('reports drift when the class a member was scoped to is renamed away', () => {
    const file = 'node_modules/@deepseek-ai/dsh-token-meter/lib/index.js'
    const files = hostFixture()
    files[file] = files[file].replace('var TokenMeter = class TokenMeter extends Service {', 'var MeterRack = class MeterRack extends Service {')
    const result = gateAgainst('entity-renamed', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT ANCHOR scope marker missing: no declaration of TokenMeter was found in ${file}`)
    expect(result.stderr).toContain('anchor location failure, not a missing host member')
    // The class is renamed, but its members are still declared: this is not a
    // missing host member, and must not be reported as one.
    expect(result.stderr).not.toMatch(/DRIFT PRESENT measure/)
    expect(result.stderr).not.toContain('no longer declares it')
  })

  it('distinguishes an unreachable anchor from a genuinely missing member', () => {
    const file = 'node_modules/@deepseek-ai/dsh-token-meter/lib/index.js'
    const anchorFiles = hostFixture()
    anchorFiles[file] = anchorFiles[file].replace('var TokenMeter = class TokenMeter extends Service {', 'var MeterRack = class MeterRack extends Service {')
    const anchorResult = gateAgainst('anchor-vs-missing-anchor', anchorFiles)
    expect(anchorResult.status, output(anchorResult)).toBe(0)
    expect(anchorResult.stderr).toMatch(/DRIFT ANCHOR PRESENT measure/)
    expect(anchorResult.stderr).not.toMatch(/DRIFT PRESENT measure/)

    const missingResult = gateAgainst('anchor-vs-missing-member', hostFixture({ omitMembers: ['TokenMeter.measure'] }))
    expect(missingResult.status, output(missingResult)).toBe(0)
    expect(missingResult.stderr).toMatch(/DRIFT PRESENT measure/)
    expect(missingResult.stderr).toContain('no longer declares it')
    expect(missingResult.stderr).not.toContain('ANCHOR')
  })

  it('reports drift when the service name the plugin injects is renamed away', () => {
    const result = gateAgainst('service-renamed', hostFixture({ omitServices: ['tokenMeter'] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT scope marker missing: node_modules/@deepseek-ai/dsh-token-meter/lib/index.js no longer registers the service "tokenMeter"')
  })

  it('reports drift when a contract file is missing, naming the entity it declares', () => {
    const file = 'node_modules/@deepseek-ai/dsh-session-query/lib/index.js'
    const result = gateAgainst('file-gone', hostFixture({ omitFiles: [file] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT contract file missing: ${file}`)
    expect(result.stderr).toContain('SessionQueryEngine')
  })

  it('reports drift when no candidate declares the client remote, naming every candidate', () => {
    const candidates = ['node_modules/@deepseek-ai/dsh-api-gateway/lib/client.js', 'node_modules/@deepseek-ai/dsh-api-gateway/lib/client.browser.js']
    const result = gateAgainst('client-remote-gone', hostFixture({ omitFiles: candidates }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT contract file missing: ${candidates.join(' or ')}`)
    expect(result.stderr).toContain('ClientRemoteService')
  })

  // A path that is not a DSH app at all is not host drift — it is a usage error,
  // and it must still fail hard: silently reading "no app" would mask a typo.
  it('goes red on a mistyped override instead of reading "no app installed"', () => {
    const { status, stderr } = runGate([], { DSH_APP_ROOT: path.join(fixtureRoot, 'definitely-not-an-app') })
    expect(status, stderr).toBe(1)
    expect(stderr).toContain('is not a DSH Desktop app')
  })

  it('goes red on an existing but unrelated directory', () => {
    const dir = writePluginTree('unrelated-app', { 'readme.txt': 'not an app\n' })
    const { status, stderr } = runGate([], { DSH_APP_ROOT: dir })
    expect(status, stderr).toBe(1)
    expect(stderr).toContain('is not a DSH Desktop app')
  })

  it('prints an explicit SKIP and exits zero when no app is installed at all', () => {
    // On a machine with an installation the SKIP branch cannot be reached by
    // inference, so the well-known candidates are not in play here: the override
    // is simply absent, which is what CI sees.
    const discovered = resolveHostApp()
    const result = runGate([])
    expect(result.status, output(result)).toBe(0)
    if (discovered === undefined) expect(result.stdout).toContain('SKIP')
    else expect(output(result)).toMatch(/check-host-contract: (OK|SKIP|.*drift finding)/)
  })
})

describe('check-host-contract: the slot catalog', () => {
  it('reports drift (exit 0) when a slot entry the plugin registers against is gone', () => {
    const result = gateAgainst('catalog-entry-gone', hostFixture({ omitSlots: ['conversation.chat.node'] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT catalog entry missing: conversation.chat.node')
  })

  it('reports drift when the catalog file itself is gone, without skipping the entry assertions', () => {
    const result = gateAgainst('catalog-file-gone', hostFixture({ omitFiles: [SLOT_CATALOG.file] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain(`DRIFT catalog file missing: ${SLOT_CATALOG.file}`)
    // Reported once and outside the entry loop: a missing file must not read as
    // "there were no entries to check".
    expect(result.stderr.match(/DRIFT catalog file missing/g) ?? []).toHaveLength(1)
  })

  it('reports drift when an entry stops declaring standardProps', () => {
    const result = gateAgainst('catalog-props-gone', hostFixture({ omitProps: ['conversation.chat.node#standardProps'] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT catalog entry')
    expect(result.stderr).toContain('declares no standardProps')
  })

  for (const prop of SLOT_CATALOG.entries[0].standardProps) {
    it(`reports drift when chat.node stops delivering ${prop}`, () => {
      const result = gateAgainst(`catalog-prop-${prop}`, hostFixture({ omitProps: [`conversation.chat.node#${prop}`] }))
      expect(result.status, output(result)).toBe(0)
      expect(result.stderr).toContain(`DRIFT catalog entry`)
      expect(result.stderr).toContain(`standardProps no longer delivers ${prop}`)
    })
  }

  it('reports drift when assistant-actions stops declaring its owner props', () => {
    const result = gateAgainst('catalog-owner-props', hostFixture({ omitProps: ['conversation.chat.assistant-actions#ownerProps'] }))
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT catalog entry')
    expect(result.stderr).toContain('ownerProps no longer carries messageId')
  })

  it('reports drift when a slot changes kind under a registration that cannot follow it', () => {
    // The plugin registers a keyed cell in `conversation.chat.node` and a list
    // entry in `conversation.chat.assistant-actions`; a flip in either changes what
    // `{ key }` versus `{ id }` means at the call site.
    const files = hostFixture()
    files[SLOT_CATALOG.file] = files[SLOT_CATALOG.file].replace('\t\tkey: "conversation.chat.node",\n\t\tkind: "keyed",', '\t\tkey: "conversation.chat.node",\n\t\tkind: "list",')
    const result = gateAgainst('catalog-kind-flip', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT catalog entry conversation.chat.node')
    expect(result.stderr).toContain('declared as kind: "list"')
    // The catalog diagnostics carry the same `file:line` pointer as the rest.
    expect(result.stderr).toMatch(/dsh-cordis-client-runner\/lib\/client\.js:\d+/)
    // CONTEXT.md's vocabulary: one keyed cell by `key`, one list entry by `id`.
    expect(result.stderr).toContain('this plugin registers a keyed cell there')
  })

  it('reports drift when a slot is declared twice, rather than reading whichever came first', () => {
    const files = hostFixture()
    const entry = '\t{\n\t\tkey: "conversation.chat.node",\n\t\tkind: "keyed",'
    expect(files[SLOT_CATALOG.file]).toContain(entry)
    files[SLOT_CATALOG.file] = files[SLOT_CATALOG.file].replace(entry, `${entry}\n\t{\n\t\tkey: "conversation.chat.node",\n\t\tkind: "single",`)
    const result = gateAgainst('catalog-duplicate', files)
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('DRIFT catalog entry ambiguous: conversation.chat.node is declared 2 times')
  })
})

describe('check-host-contract: the plugin-side invariant', () => {
  /**
   * The real log-reading module: its source, and the artifact whose generated
   * banner names it. A fixture tree mirrors the tree the exemption is scoped to,
   * so the failing cases below measure the exemption's behaviour rather than the
   * absence of the module.
   */
  const logReader = () => ({ 'src/log-read.js': realFile('src/log-read.js'), 'lib/log-read.js': realFile('lib/log-read.js') })

  /** A plugin tree with one clean file in each scanned directory, plus the log reader. */
  const tree = (files = {}) => ({ 'src/index.js': 'export const apply = () => {}\n', 'lib/index.js': 'export const apply = () => {}\n', ...logReader(), ...files })

  beforeAll(() => {
    writeTree(path.join(fixtureRoot, 'healthy-app-host'), hostFixture())
  })

  const against = (name, files, extra = {}) => runGate(['--plugin-root', writePluginTree(name, files)], { DSH_APP_ROOT: path.join(fixtureRoot, 'healthy-app-host'), ...extra })

  it('passes the real plugin tree, with its real log reader', () => {
    const result = runGate([], { DSH_APP_ROOT: path.join(fixtureRoot, 'healthy-app-host') })
    expect(result.status, output(result)).toBe(0)
    expect(result.stdout).toContain('check-host-contract: OK')
    // The own tree must carry the invariant: src/client.js and the committed
    // lib/client.bundle.js each key the user row, so both must supply.
    expect(result.stdout).toContain('2 shadow user descriptor(s) supply renderSlotChain and renderSlot')
  })

  it('fails with file:line when a src/ file reads a legacy event-view member', () => {
    const result = against('plugin-legacy-src', tree({ 'src/reads-log.js': 'export function rows(session) {\n  return session.events\n}\n' }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('plugin-side legacy read src/reads-log.js:2')
    expect(result.stderr).toContain('legacy event-view member')
  })

  it('fails with file:line when a lib/ artifact reads one', () => {
    const result = against('plugin-legacy-lib', tree({ 'lib/reads-log.js': 'export const rows = (log) => log.events\n' }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('plugin-side legacy read lib/reads-log.js:1')
  })

  it('over-matches on purpose: a receiver that is not named "session" still trips it', () => {
    const result = against('plugin-destructure', tree({ 'src/reads-log.js': 'const { events } = handle\n' }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('src/reads-log.js:1')
  })

  it('over-matches the computed spelling too', () => {
    // `session["events"]` reads the same member through a different spelling; the
    // invariant protects the member, not the punctuation.
    const result = against('plugin-computed', tree({ 'src/reads-log.js': 'export const rows = (session) => session["events"]\n' }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('plugin-side legacy read src/reads-log.js:1')
  })

  it('exempts the conversation-definition REGISTRY read, and only that expression', () => {
    const registry = against('plugin-registry', tree({ 'src/client.js': 'export const apply = (ctx) => ctx.uiConversation.events.register(definition)\n' }))
    expect(registry.status, output(registry)).toBe(0)

    const contents = against('plugin-registry-contents', tree({ 'src/client.js': 'export const rows = (service) => service.events.map((event) => event.seq)\n' }))
    expect(contents.status, output(contents)).toBe(1)
    expect(contents.stderr).toContain('plugin-side legacy read src/client.js:1')
  })

  it('exempts the registration on a line, not the whole line', () => {
    // The exemption is an expression: a line that registers a definition AND reads
    // the member for its contents is still a legacy read.
    const mixed = 'export const apply = (ctx) => { ctx.uiConversation.events.register(definition); return ctx.uiConversation.events.map((event) => event.seq) }\n'
    const result = against('plugin-registry-mixed', tree({ 'src/client.js': mixed }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('plugin-side legacy read src/client.js:1')
  })

  it('scopes the exemption to the module that declares it: a byte-identical copy is not the log reader', () => {
    const result = against('plugin-scoped', tree({ 'src/reads-log.js': realFile('src/log-read.js') }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('src/reads-log.js:')
  })

  it('treats a tree with no log-reading module as drift', () => {
    const result = against('plugin-stale', { 'src/index.js': 'export const apply = () => {}\n', 'lib/index.js': 'export const apply = () => {}\n' })
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('0 log-reading module(s)')
  })

  it('refuses a second claimant of the exemption inside one directory', () => {
    const result = against('plugin-second', tree({ 'lib/second-reader.js': '/* GENERATED FILE — do not edit by hand; built from src/log-read.js by scripts/build.mjs */\nexport const rows = (log) => log.events\n' }))
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('2 log-reading module(s)')
  })

  it('fails when the scanned tree has no JavaScript at all — a vacuously green invariant', () => {
    const result = against('plugin-empty', { 'src/.keep': '', 'lib/.keep': '' })
    expect(result.status, output(result)).toBe(1)
    expect(result.stderr).toContain('vacuously green invariant')
  })

  describe('the chain-seat supply invariant', () => {
    /**
     * A client half whose shadow user descriptor keeps or drops each binding
     * the host user renderer calls: the 0.2.2-rc.1 chain seat and the 0.3.0
     * `conversation.chat.user-actions` list slot.
     * @param options - which of `renderSlotChain` / `renderSlot` to supply.
     */
    const clientHalf = ({ renderSlotChain = true, renderSlot = true } = {}) => [
      'export const reconcile = (inputScope) => {',
      '  inputScope.slots.register({',
      "    name: 'conversation.chat.node', key: 'user', locale: 'dsh-resend',",
      "    inject: (sessionId) => ({ readInput: () => inputScope.conversation?.input }),",
      ...(renderSlotChain ? ['    renderSlotChain: () => null,'] : []),
      ...(renderSlot ? ['    renderSlot: () => null,'] : []),
      '  })',
      '}',
    ].join('\n') + '\n'

    it('passes when the client half supplies the chain-seat renderer', () => {
      const result = against('plugin-chain-ok', { ...tree(), 'src/client.js': clientHalf() })
      expect(result.status, output(result)).toBe(0)
      expect(result.stdout).toContain('1 shadow user descriptor(s) supply renderSlotChain and renderSlot')
    })

    it('goes red when the descriptor stops supplying the chain-seat binding', () => {
      const result = against('plugin-chain-gone', { ...tree(), 'src/client.js': clientHalf({ renderSlotChain: false }) })
      expect(result.status, output(result)).toBe(1)
      expect(result.stderr).toContain('chain-seat supply src/client.js')
      expect(result.stderr).toContain('renderSlotChain')
      expect(result.stderr).toContain('slot entry crashed')
    })

    it('goes red when the descriptor stops supplying renderSlot', () => {
      const result = against('plugin-render-slot-gone', { ...tree(), 'src/client.js': clientHalf({ renderSlot: false }) })
      expect(result.status, output(result)).toBe(1)
      expect(result.stderr).toContain('chain-seat supply src/client.js')
      expect(result.stderr).toContain('renderSlot')
      expect(result.stderr).toContain('slot entry crashed')
      expect(result.stderr).not.toContain('renderSlotChain')
    })

    it('judges a foreign tree for what it contains: no descriptor, no vacuous alarm', () => {
      // The lost-descriptor alarm has ground truth only in the gate's own tree.
      // A fixture that names a file src/client.js without the client half is
      // judged for what it contains — and contains no descriptor.
      const result = against('plugin-chain-orphan', { ...tree(), 'src/client.js': 'export const reconcile = () => {}\n' })
      expect(result.status, output(result)).toBe(0)
    })
  })
})

const installed = resolveHostApp()

describe.runIf(installed !== undefined && installed.kind === 'dir')('check-host-contract against the installed app', () => {
  /** The contract's real files, copied into a temp tree so they can be mutated. */
  function copyOfInstalledContract(name) {
    const files = {}
    for (const file of contractFiles()) {
      const text = installed.read(file)
      if (text !== undefined) files[file] = text
    }
    // A candidate list is satisfied by whichever candidate the installation
    // ships; a table that has drifted from every known location of an entity is
    // still out of date, and must fail loudly rather than copy a silent subset.
    for (const entry of ENTITIES) {
      if (!entityFiles(entry).some((file) => files[file] !== undefined)) {
        throw new Error(`the installed app has none of ${entityFiles(entry).join(' or ')}: the contract table is out of date`)
      }
    }
    return writePluginTree(name, files)
  }

  it('is green on this machine’s installation', () => {
    const result = runGate([], { DSH_APP_ROOT: installed.root })
    expect(result.status, output(result)).toBe(0)
    expect(output(result)).toContain(installed.describe())
  })

  it('reports drift when a member is deleted from real host source', () => {
    const dir = copyOfInstalledContract('installed-copy')
    const file = path.join(dir, 'node_modules/@deepseek-ai/dsh-session-query/lib/index.js')
    writeFileSync(file, splice(readFileSync(file, 'utf8'), '\tasync readSession(sessionId) {', '\tasync readSessionRenamed(sessionId) {', 'readSession'))
    const result = runGate([], { DSH_APP_ROOT: dir })
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('PRESENT readSession')
  })

  it('reports drift when a member bolted onto real host source is removed', () => {
    // The bolt-on path is the one the region scan cannot see, so it is proved
    // against the host's own spelling rather than only against a fixture.
    const dir = copyOfInstalledContract('installed-bolted')
    const file = path.join(dir, 'node_modules/@deepseek-ai/dsh-client-ui-renderer/lib/client.js')
    const source = readFileSync(file, 'utf8')
    expect(source).toContain('SlotRegistry.prototype.register = ')
    writeFileSync(file, source.replace('SlotRegistry.prototype.register = ', 'SlotRegistry.prototype.registerAway = '))
    const result = runGate([], { DSH_APP_ROOT: dir })
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('PRESENT register')
    expect(result.stderr).toContain('would fail at runtime')
  })

  it('reports drift when Session.events is bolted back onto real host source', () => {
    const dir = copyOfInstalledContract('installed-resurrect')
    const file = path.join(dir, 'node_modules/@deepseek-ai/dsh-session-store/lib/index.js')
    writeFileSync(file, `${readFileSync(file, 'utf8')}\nObject.defineProperty(Session.prototype, "events", {\n\tget() {\n\t\treturn []\n\t},\n});\n`)
    const result = runGate([], { DSH_APP_ROOT: dir })
    expect(result.status, output(result)).toBe(0)
    expect(result.stderr).toContain('ABSENT events')
    expect(result.stderr).toContain('Object.defineProperty(X.prototype, …')
  })

  it('resolves every contract path out of an archive of the installed app', () => {
    // Same files, one archive: the built-in reader is what makes this gate work on
    // a shipped installation, so it must reach every path the table names that
    // this installation ships (a candidate list is satisfied by one of its
    // candidates, and only the shipped ones are packed here).
    const archive = path.join(fixtureRoot, 'installed-packed.asar')
    const files = {}
    for (const file of contractFiles()) {
      const text = installed.read(file)
      if (text !== undefined) files[file] = text
    }
    rmSync(archive, { force: true })
    writeAsar(archive, files)

    const app = resolveHostApp({ candidates: [archive] })
    expect(app.kind).toBe('asar')
    for (const file of Object.keys(files)) expect(app.read(file), `${file} inside the archive`).toBeDefined()

    const gate = runGate([], { DSH_APP_ASAR: archive })
    expect(gate.status, output(gate)).toBe(0)
    expect(output(gate)).toContain('packed app')
    app.close?.()
  })
})
