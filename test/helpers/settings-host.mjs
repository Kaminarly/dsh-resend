import { Context, Service } from '@deepseek-ai/cordis'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { provideStandInServices } from '../../scripts/host-services.mjs'
import * as host from '../../lib/index.js'
import { rootDir } from './dsh.mjs'
import { resolveTestHostApp, resolveTestHostAppDir } from './test-host-app.mjs'
import vm from 'node:vm'

/**
 * The durable tests import the host's packages, which a packed installation
 * cannot serve; start that unpack when this helper loads rather than inside
 * the first test body, where a full extraction would time out the test. A
 * failure is remembered and re-thrown from `settingsHost`, so the suite
 * reports it instead of the whole run crashing on an unhandled rejection.
 */
let unpackedHostError
const unpackedHostApp = process.env.DSH_SETTINGS_HOST_ROOT === undefined || process.env.DSH_SETTINGS_HOST_ROOT === ''
  ? resolveTestHostAppDir().catch((error) => {
    unpackedHostError = error
    return undefined
  })
  : undefined

const LOCKED_HOST_PACKAGES = {
  '@deepseek-ai/cordis-plugin-loader': '1.2.0',
  '@deepseek-ai/dsh-app-boot': '0.3.0-rc.2',
  '@deepseek-ai/dsh-config-editor': '0.3.0-rc.2',
  '@deepseek-ai/dsh-settings': '0.3.0-rc.2',
  '@deepseek-ai/dsh-typert-registry': '0.3.0-rc.2',
  '@deepseek-ai/dsh-client-ui-chat': '0.3.0-rc.2',
  '@deepseek-ai/dsh-client-ui-conversation': '0.3.0-rc.2',
  '@deepseek-ai/dsh-client-ui-settings': '0.3.0-rc.2',
}

async function lockedPackageHost(root, home) {
  const hostRoot = path.resolve(root)
  for (const [name, version] of Object.entries(LOCKED_HOST_PACKAGES)) {
    const manifestPath = path.join(hostRoot, 'node_modules', ...name.split('/'), 'package.json')
    let manifest
    try { manifest = JSON.parse(requireRead(manifestPath, 'utf8')) } catch {
      throw new Error('Pinned settings host package is missing: ' + name)
    }
    if (manifest.version !== version) {
      throw new Error('Pinned settings host package ' + name + ' must be ' + version + '; found ' + manifest.version)
    }
  }
  const project = JSON.parse(requireRead(path.join(hostRoot, 'package.json'), 'utf8'))
  const dependencies = { ...project.dependencies, ...project.devDependencies, ...project.peerDependencies }
  const installAnchor = path.join(home, 'locked-dsh-host', 'package.json')
  await mkdir(path.dirname(installAnchor), { recursive: true })
  await writeFile(installAnchor, JSON.stringify({
    name: 'dsh-plugin-desktop',
    version: '2.0.28-next',
    dependencies,
  }, null, 2) + '\n')
  return {
    kind: 'dir',
    root: hostRoot,
    installAnchor,
    read(relativePath) {
      try { return requireRead(path.join(hostRoot, ...relativePath.split('/')), 'utf8') } catch { return undefined }
    },
    describe: () => 'locked DSH host packages in ' + hostRoot,
  }
}

/** Run durable settings tests against the installed host or explicit locked host packages. */
export async function settingsHost(home, name, state, initialConfig = {}) {
  const configuredRoot = process.env.DSH_SETTINGS_HOST_ROOT
  const locked = configuredRoot !== undefined && configuredRoot !== ''
  const testApp = locked ? resolveTestHostApp() : await unpackedHostApp
  if (!locked && unpackedHostError !== undefined) throw unpackedHostError
  const app = locked ? await lockedPackageHost(testApp.root, home) : testApp
  if (!app || app.kind !== 'dir') throw new Error('An unpacked DSH host is required for the durable settings test')
  const load = (pkg) => import(pathToFileURL(path.join(app.root, 'node_modules', pkg, 'lib/index.js')).href)
  const [{ default: Loader }, { mountRootInclude, readProfilePatches }, { default: ConfigEditor }, { default: SettingsForms }, { TypertRegistry }] = await Promise.all([
    load('@deepseek-ai/cordis-plugin-loader'), load('@deepseek-ai/dsh-app-boot'), load('@deepseek-ai/dsh-config-editor'), load('@deepseek-ai/dsh-settings'), load('@deepseek-ai/dsh-typert-registry'),
  ])
  const dir = path.join(home, 'profiles', name)
  await mkdir(dir, { recursive: true })
  const manifest = path.join(dir, 'package.json')
  try { await readFile(manifest) } catch { await writeFile(manifest, '{"dsh":{"profile":{"bundles":[]}}}\n') }
  const base = path.join(home, 'base.yml')
  await writeFile(base, '[]\n')
  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(rootDir).href + '/'
  ctx.logger.exporter({ levels: { default: 0 }, export() {} })
  await ctx.plugin(Loader)
  await ctx.plugin(TypertRegistry)
  if (state) {
    const { plugHostDoubles } = await import('./host.mjs')
    await plugHostDoubles(ctx, state)
  }
  await provideStandInServices(ctx, host, host.inject.filter(name => ctx.get(name) !== undefined))
  const profile = { name, home, dir, patchPath: path.join(dir, 'cordis.patch.yml'), installAnchor: app.installAnchor ?? path.join(app.root, 'package.json'), overlayPaths: [] }
  // The plugin row lives in the profile's own patch file, the layer the 0.3.0
  // ConfigEditor reads and rewrites. A synthetic base patch supplied through
  // `profileContext.readPatches` stays invisible to ConfigEditor's declaration
  // checks, so every settings write is rejected as overridden. The bundle list
  // stays minimal and the host's native YAML reader owns the user layer.
  const yaml = (await import('js-yaml')).default
  const patchFileExists = await readFile(profile.patchPath).then(() => true, error => {
    if (error.code === 'ENOENT') return false
    throw error
  })
  if (!patchFileExists) {
    await writeFile(profile.patchPath, yaml.dump([{
      insert: [{ id: 'dsh-resend', name: pathToFileURL(path.join(rootDir, 'lib/index.js')).href, config: initialConfig }],
    }]), 'utf8')
  }
  await ctx.plugin(class extends Service {
    constructor(scope) { super(scope, 'profileContext'); Object.assign(this, profile) }
  })
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    await mountRootInclude(ctx, base, readProfilePatches('dsh', profile))
    await ctx.get('loader').await()
  } finally {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
  }
  await ctx.plugin(ConfigEditor)
  await ctx.plugin(SettingsForms)
  await ctx.get('loader').await()
  const settings = ctx.get('settings')
  const entry = ctx.get('loader').resolve('include:dsh-resend') ?? [...ctx.get('loader').entries()].find(e => e.options.id === 'dsh-resend')
  if (entry?.fiber?.state !== 2) throw new Error('Preferences host did not activate: ' + entry?.fiber?.state)
  return { ctx, settings, entry, profile, app, async close() { await ctx.fiber.dispose() } }
}

import { readFileSync as requireRead } from 'node:fs'

/** Materialize the installed client provider with this test's one React/store runtime. */
export async function settingsClientProvider(host, { failRead, write, receiveEvent } = {}) {
  // Store runtime boundary: immutable snapshots, with the installed provider
  // itself owning reads, revisions, queues, recovery and invalidation handling.
  const createSnapshotStore = (initial) => {
    let snapshot = initial
    const listeners = new Set()
    const set = (next) => { snapshot = next; listeners.forEach(fn => fn()) }
    return { getSnapshot: () => snapshot, set,
      update(fn) { const next = structuredClone(snapshot); fn(next); set(next) },
      subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    }
  }
  const source = host.app.read('node_modules/@deepseek-ai/dsh-client-ui-settings/lib/client.js')
  let registration
  vm.runInNewContext(source, { window: { __ModuleLoader__: { load: value => { registration = value } } }, structuredClone, Promise })
  const schema = (await import('@deepseek-ai/schemastery')).default
  const provider = registration.factory(name => {
    if (name === '@deepseek-ai/cordis') return { Service }
    if (name === '@deepseek-ai/dsh-client-store') return { createSnapshotStore }
    if (name === '@deepseek-ai/schemastery') return { default: schema }
    throw new Error('Unexpected settings provider dependency ' + name)
  })
  const ctx = new Context()
  await ctx.plugin(class extends Service {
    constructor(scope) {
      super(scope, 'remote')
      this.$host = { isLoopback: true }
      this.$on = (name, fn) => host.ctx.on(name, (...args) => {
        if (receiveEvent?.(name, args) !== false) return fn(...args)
      })
      new class extends Service {
        constructor(scope) { super(scope, 'remote.settings') }
        async describe() {
          if (failRead?.()) throw new Error('simulated disconnect')
          return { ok: true, value: { writable: true, namespaces: host.settings.describe() } }
        }
        async mutate(ns, ops, revision) {
          const run = async () => {
            await host.settings.mutate(ns, ops, revision)
            return { ok: true, value: host.settings.describe().find(row => row.ns === ns) }
          }
          return write ? write(run) : run()
        }
      }(scope)
    }
  })
  await ctx.plugin(provider)
  const forms = ctx.get('configForms')
  if (!forms) throw new Error('Installed ConfigForms provider did not activate')
  await forms.describe().ensure()
  return { ctx, forms, async close() { await ctx.fiber.dispose() } }
}
