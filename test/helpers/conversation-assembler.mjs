import vm from 'node:vm'
import { resolveTestHostApp } from './test-host-app.mjs'

/**
 * DSH 0.2.2-rc.5 ships minified client bundles: every `//#region` /
 * `//#endregion` comment is stripped (npm packages and Desktop asar alike),
 * so region slicing no longer matches. Top-level identifier declarations
 * survive minification, so we anchor on those instead and cut one contiguous
 * span that covers every dependency of the Definitions / Assembler:
 *
 * - chat: from the surface-event helpers (`SURFACE_EVENT_TYPES` /
 *   `isAppendSurfaceEvent`, which 0.3.0 bundles in the chat client before the
 *   `PartialArguments` declaration the Definitions need), through
 *   `PartialArguments`, to the end of the last requested Definition
 *   (`toolDefinition`, or `turnTailDefinition` when turnTail is asked for). The
 *   span also carries CSS-module data, locale tables and UI component
 *   declarations; those evaluate against the external stand-ins below. CSS
 *   injection is guarded by `typeof document !== 'undefined'` and stays inert
 *   because the sandbox has no DOM.
 * - conversation: from the `PartialArguments` declaration to the start of
 *   `ConversationDefinitionRegistry` (the minified equivalent of the old
 *   `definition-registry.js` region boundary). That covers util/values,
 *   `conversationContextKey`, the location index, the Assembler itself and
 *   the helpers declared right after it (`isLocationBoundary`,
 *   `requireState`) which the Assembler calls at runtime.
 *
 * The Definitions and the Assembler are the host's real code, executed
 * verbatim; only the external UI modules bundled around them are stubbed.
 * Missing anchors throw loudly, like the old region boundaries did.
 */

/** Index of `var/const/let <name> =` (whitespace around `=` tolerated). */
function declarationStart(source, name) {
  const match = new RegExp('(?:var|const|let)\\s+' + name + '(?![A-Za-z0-9_$])\\s*=').exec(source)
  if (!match) throw new Error('Installed host declaration not found: ' + name)
  return match.index
}

/**
 * End of a `var/const/let <name> = class {...}` / `= {...}` declaration:
 * brace-match the first body brace after the declaration start, skipping
 * strings, template literals (including `${...}`), comments and regex
 * literals so braces inside them cannot skew the depth.
 */
function declarationEnd(source, name) {
  const start = declarationStart(source, name)
  const open = source.indexOf('{', start)
  if (open < 0) throw new Error('Installed host declaration has no body: ' + name)
  let end = matchBrace(source, open) + 1
  if (source[end] === ';') end += 1
  // The extracted declaration must be syntactically complete on its own.
  new vm.Script(source.slice(start, end), { filename: 'host-declaration-' + name })
  return end
}

function matchBrace(source, open) {
  const stack = ['outer']
  const keywords = new Set(['return', 'typeof', 'case', 'in', 'of', 'new', 'delete', 'void', 'do', 'else', 'yield', 'await', 'instanceof'])
  let i = open + 1
  let state = 'code'
  let prev = ''
  let word = ''
  while (i < source.length) {
    const c = source[i]
    if (state === 'code') {
      if (c === '/' && source[i + 1] === '/') { state = 'line'; i += 2; continue }
      if (c === '/' && source[i + 1] === '*') { state = 'block'; i += 2; continue }
      if (c === "'" || c === '"') { state = c; i += 1; continue }
      if (c === '`') { state = 'template'; i += 1; continue }
      if (c === '/' && (prev === '' || '=([{,;:!&|?+-*%~^<>'.includes(prev) || keywords.has(word))) { state = 'regex'; i += 1; continue }
      if (c === '{') stack.push('code')
      else if (c === '}') {
        const top = stack.pop()
        if (top === 'outer') return i
        if (top === 'template') state = 'template'
      }
      if (!/\s/.test(c)) { prev = c; word = /[A-Za-z0-9_$]/.test(c) ? word + c : '' }
      i += 1
      continue
    }
    if (state === 'line') { if (c === '\n') state = 'code'; i += 1; continue }
    if (state === 'block') { if (c === '*' && source[i + 1] === '/') { state = 'code'; i += 2; continue } i += 1; continue }
    if (state === "'" || state === '"') {
      if (c === '\\') { i += 2; continue }
      if (c === state) state = 'code'
      i += 1
      continue
    }
    if (state === 'template') {
      if (c === '\\') { i += 2; continue }
      if (c === '`') { state = 'code'; i += 1; continue }
      if (c === '$' && source[i + 1] === '{') { stack.push('template'); state = 'code'; i += 2; continue }
      i += 1
      continue
    }
    if (state === 'regex') {
      if (c === '\\') { i += 2; continue }
      if (c === '[') {
        i += 1
        while (i < source.length) {
          if (source[i] === '\\') { i += 2; continue }
          if (source[i] === ']') { i += 1; break }
          i += 1
        }
        continue
      }
      if (c === '/') { state = 'code'; i += 1; while (i < source.length && /[a-z]/.test(source[i])) i += 1; continue }
      if (c === '\n') throw new Error('Unterminated regex literal in host bundle at ' + i)
      i += 1
      continue
    }
  }
  throw new Error('Unbalanced braces in host bundle from ' + open)
}

/**
 * Stand-in for the host's external `@deepseek-ai/dsh-client-store` module.
 * The sliced code only uses it as a subscription hub (createSnapshotStore /
 * notifySubscribers); none of it is Definition or Assembler logic.
 */
function hostStoreStub() {
  return {
    defineStore: spec => spec,
    createSnapshotStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
        publish(next) { value = next; for (const listener of [...listeners]) listener() },
      }
    },
    notifySubscribers(listeners) { for (const listener of [...listeners]) listener() },
  }
}

/**
 * Stand-ins for the external UI modules the chat bundle binds at its top
 * (react, react/jsx-runtime, primitives, react-dom, react-virtual). Only
 * top-level UI declarations touch them (memo/forwardRef wrappers, the
 * PROCESS_ICONS jsx table, css-module data); component bodies never run here.
 */
function chatModuleStubs() {
  const element = (type, props) => ({ type, props: props ?? {} })
  const dummyComponent = name => function HostPrimitiveStub() { return null }
  return {
    react: {
      memo: component => component,
      forwardRef: render => render,
      Fragment: Symbol.for('react.fragment'),
      createElement: (type, props, ...children) => element(type, { ...props, children }),
    },
    react_jsx_runtime: { jsx: element, jsxs: element, Fragment: Symbol.for('react.fragment') },
    _deepseek_ai_dsh_client_ui_primitives_client: new Proxy({}, {
      get: (_target, property) => typeof property === 'string' ? dummyComponent(property) : undefined,
    }),
    _deepseek_ai_dsh_client_store: hostStoreStub(),
    react_dom: { createPortal: children => children, flushSync: fn => fn() },
    _tanstack_react_virtual: {},
  }
}

/** Run the installed browser assembler itself, without booting its editor/UI. */
export function installedConversationAssembler(definitions) {
  const app = resolveTestHostApp()
  if (!app) return undefined
  try {
    const source = app.read('node_modules/@deepseek-ai/dsh-client-ui-conversation/lib/client.js')
    if (typeof source !== 'string') throw new Error('Installed conversation bundle missing')
    const start = declarationStart(source, 'PartialArguments')
    const end = declarationStart(source, 'ConversationDefinitionRegistry')
    if (end <= start) throw new Error('Installed conversation assembler boundaries changed')
    const slice = source.slice(start, end)
    if (!slice.includes('function conversationContextKey(')
      || !/(?:var|const|let)\s+ConversationNodeAssembler\s*=/.test(slice)) {
      throw new Error('Installed conversation assembler boundaries changed')
    }
    const Assembler = vm.runInNewContext(slice + '\n;ConversationNodeAssembler', {
      _deepseek_ai_dsh_client_store: hostStoreStub(),
    }, { filename: 'dsh-client-ui-conversation/lib/client.js (assembler slice)' })
    return new Assembler({ entries: () => definitions, fallbackEntry: () => undefined }, { entries: () => [] })
  } finally { app.close?.() }
}

export function assemblerChatSnapshot(assembler) {
  assembler.flush()
  const nodes = [...assembler.contexts.values()].map((context) => context.definition.buildViewNode?.(context)).filter(Boolean)
  return { nodes: new Map(nodes.map((node) => [node.key, node])) }
}

/** The installed host's message, assistant and tool Definitions, without its UI. */
export function installedChatDefinitions({ turnTail = false } = {}) {
  const app = resolveTestHostApp()
  if (!app) return undefined
  try {
    const source = app.read('node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js')
    if (typeof source !== 'string') throw new Error('Installed chat bundle missing')
    // One contiguous span: util/values (PartialArguments) first, then every
    // module the Definitions depend on, ending with the last Definition asked
    // for. The tool Definition reads PartialArguments from the span's head.
    const start = declarationStart(source, 'PartialArguments')
    const end = declarationEnd(source, turnTail ? 'turnTailDefinition' : 'toolDefinition')
    if (end <= start) throw new Error('Installed Chat Definition boundaries changed')
    const slice = source.slice(start, end)
    const names = ['messageDefinition', 'assistantDefinition', 'toolDefinition', ...(turnTail ? ['turnTailDefinition'] : [])]
    for (const name of names) {
      if (!new RegExp('(?:var|const|let)\\s+' + name + '(?![A-Za-z0-9_$])\\s*=').test(slice)) {
        throw new Error('Installed Chat Definition region changed: ' + name)
      }
    }
    // The message Definition's match uses the chat bundle's own
    // isAppendSurfaceEvent helper. Since 0.3.0 that helper sits before the
    // PartialArguments declaration and is not part of the Definition span, so
    // prepend the real helper region rather than stubbing its semantics.
    const helpersStart = source.indexOf('const SURFACE_EVENT_TYPES=')
    const helpersEnd = helpersStart < 0 ? -1 : source.indexOf('function SessionSeq(', helpersStart)
    if (helpersStart < 0 || helpersEnd <= helpersStart) {
      throw new Error('Installed Chat surface-event helpers changed')
    }
    const definitions = source.slice(helpersStart, helpersEnd) + '\n' + slice
    return vm.runInNewContext(definitions + '\n;[messageDefinition, assistantDefinition, toolDefinition' + (turnTail ? ', turnTailDefinition' : '') + ']', chatModuleStubs(), { filename: 'dsh-client-ui-chat/lib/client.js (definitions slice)' })
  } finally { app.close?.() }
}
