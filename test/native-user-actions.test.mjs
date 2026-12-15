import { describe, expect, it } from 'vitest'
import { createElement, memo } from 'react'
import { clientHalf } from '../scripts/client-bundle.mjs'
import { clientComposition } from './helpers/client.mjs'
import { renderDom, editorText } from './helpers/render.mjs'
import { readyPreferences } from './helpers/preferences.mjs'
import { resolveHostApp } from '../scripts/host-app.mjs'
import vm from 'node:vm'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'

const face = clientHalf().exports
const user = { key: 'user-2', kind: 'user', anchorSeq: 2,
  data: { seq: 2, time: 123, content: [{ type: 'text', text: '中文原文\n第二行' }, { type: 'file', attachment: { name: '说明.md' } }], referenceLabels: ['src/a.js'], skillNames: ['grilling'] } }
const snapshot = { nodes: new Map([[user.key, user]]) }
const props = { node: user, sessionId: 's', t: (key) => key, useChat: (select) => select(snapshot), useInput: (select) => select({ phase: 'plain' }),
  useSession: (select) => select({ running: false }), inputActions: { setDraft() {} }, readInput: () => ({ phase: 'plain' }),
  // Since 0.2.2-rc.1 the renderer's kit hands the user row a `renderSlotChain`
  // binding for the `conversation.chat.user.before` chain seat. This row's
  // entry descriptor supplies the null renderer (the host owns the seat), so
  // the merged props always carry a callable binding.
  renderSlotChain: (slotKey, owner, options) => null }

function Bubble({ node, content, actions, renderMessageImages, references, referenceLabels, skillNames, renderSlotChain }) {
  // The host bubble renders the chain seat above the bubble content. The
  // stand-in mirrors that call: a missing binding is the exact crash the
  // 0.2.2-rc.1 renderer produced before the entry descriptor supplied one.
  // The 0.2.2-rc.1 host hands the bubble the factory seat (`renderFactorySlot`)
  // instead of `renderMessageImages`, and drops `references` — the stand-in
  // therefore treats both as optional so it stands in for either generation.
  const seat = typeof renderSlotChain === 'function'
    ? renderSlotChain('conversation.chat.user.before', { source: node?.data?.source ?? null, kind: node?.kind }, { fallback: null })
    : null
  return createElement('div', { 'data-original-bubble': true }, seat, content[0].text,
    createElement('span', null, content[1].attachment.name, referenceLabels, skillNames),
    createElement('button', { 'aria-label': '引用', onClick: () => references?.openFile?.('src/a.js') }),
    typeof renderMessageImages === 'function' ? renderMessageImages({ images: ['fixture-image'] }) : null, actions(content[0].text))
}
function Actions({ extraActions, text, time, t }) {
  return createElement('div', { 'data-original-actions': true, 'data-time': time },
    createElement('button', { 'aria-label': t('copy'), 'data-copy-text': text }), extraActions)
}
const original = memo(({ node, t, renderMessageImages, openFile, openSkill, renderSlotChain }) => createElement(Bubble, {
  ...node.data, node, t, renderSlotChain, renderMessageImages, references: { openFile, openSkill },
  actions: (text) => createElement(Actions, { text, time: node.data.time, t }),
}))

async function mounted(Original = original, overrides = {}) {
  const seen = []
  const remote = { resend: { conversation: async () => ({ ok: true, value: { ok: true, value: { userSeqs: [2], lastUserSeq: 2, assistantSeqs: [] } } }) } }
  const Surface = face.userMessageSurface(Original, face.createResendOperations(remote), readyPreferences(face), (key) => '宿主:' + key)
  const fallback = (hostProps) => createElement(Original, { ...hostProps, t: (key) => '宿主:' + key })
  const dom = await renderDom(createElement(face.withPanelBoundary(Surface, 'panel.error.userActions', undefined, fallback), {
    ...props, renderMessageImages: () => createElement('span', { 'data-image': true }, '图片'), openFile: (path) => seen.push(path), openSkill() {},
    ...overrides,
  }))
  return { ...dom, seen }
}

describe('user actions stay in the original host message', () => {
  it('retains the host bubble, attachments, references, copy text and clock; edit is its next action', async () => {
    const dom = await mounted()
    try {
      const actions = dom.container.querySelector('[data-original-actions]')
      const buttons = [...actions.querySelectorAll('button')]
      expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['宿主:copy', 'row.edit'])
      expect(buttons[1].textContent).toBe('')
      expect(buttons[0].getAttribute('data-copy-text')).toBe('中文原文\n第二行')
      expect(actions.getAttribute('data-time')).toBe('123')
      expect(dom.container.textContent).toContain('说明.mdsrc/a.jsgrilling图片')
      await dom.click(dom.container.querySelector('[aria-label="引用"]'))
      expect(dom.seen).toEqual(['src/a.js'])
      await dom.click(buttons[1])
      expect(editorText(dom.container.querySelector('[role="textbox"]'))).toBe('中文原文\n第二行')
      expect(dom.container.querySelectorAll('[data-original-bubble]')).toHaveLength(1)
      expect(dom.container.querySelectorAll('.dsh-resend-editor-surface button')).toHaveLength(2)
      expect(dom.container.querySelectorAll('.dsh-resend-editor-actions button')).toHaveLength(1)
    } finally { await dom.cleanup() }
  })

  it('keeps the original bubble and reports incompatible host output', async () => {
    const dom = await mounted(memo(() => createElement('div', { 'data-original-bubble': true }, '保留原消息')))
    try {
      expect(dom.container.textContent).toContain('保留原消息')
      expect(dom.container.querySelector('[role=alert]').textContent).toBe('row.hostIncompatible')
      expect(dom.container.querySelector('[aria-label="row.edit"]')).toBeNull()
    } finally { await dom.cleanup() }
  })

  it('retains the original message when the host action callback becomes incompatible', async () => {
    const dom = await mounted(memo(({ node, renderMessageImages, openFile }) => createElement(Bubble, {
      ...node.data, renderMessageImages, references: { openFile }, actions: () => null,
    })))
    try {
      expect(dom.container.querySelectorAll('[data-original-bubble]')).toHaveLength(1)
      expect(dom.container.textContent).toContain('中文原文\n第二行')
      expect(dom.container.textContent).toContain('说明.md')
      expect(dom.container.querySelector('[role=alert]')).not.toBeNull()
      expect(dom.container.querySelector('[aria-label="row.edit"]')).toBeNull()
    } finally { await dom.cleanup() }
  })

  it('reconciles a late host renderer and removes its decorator when that renderer leaves', async () => {
    const composition = await clientComposition()
    composition.record.replaceHostUser(undefined)
    const fiber = composition.ctx.plugin(clientHalf().exports)
    await fiber
    await new Promise((resolve) => setTimeout(resolve, 20))
    const seat = () => composition.record.mounts.filter((entry) => entry.options.key === 'user')
    expect(seat()).toHaveLength(0)
    composition.record.replaceHostUser({ component: original, locale: 'chat', options: { key: 'user', priority: 0 } })
    expect(seat()).toHaveLength(1)
    expect(seat()[0].options.priority).toBe(-1)
    // The renderer merges the entry's `inject` extras into the row props:
    // since 0.2.2-rc.1 the host user renderer calls the `renderSlotChain`
    // binding and since 0.3.0 it also calls `renderSlot` for the user-actions
    // list slot, so the descriptor must keep supplying both — the guard for the
    // `renderSlot is not a function` crash in the row's crash boundary.
    const extras = seat()[0].options.inject('s')
    expect(typeof extras.readInput).toBe('function')
    expect(typeof extras.renderSlotChain).toBe('function')
    expect(extras.renderSlotChain('conversation.chat.user.before', { source: null, kind: 'user' }, { fallback: null })).toBeNull()
    expect(typeof extras.renderSlot).toBe('function')
    expect(extras.renderSlot('conversation.chat.user-actions', { messageId: 'm-2' })).toBeNull()
    composition.record.replaceHostUser(undefined)
    expect(seat()).toHaveLength(0)
    await fiber.dispose()
    composition.record.replaceHostUser({ component: original, locale: 'chat', options: { key: 'user' } })
    expect(seat()).toHaveLength(0)
  })
})

const app = resolveHostApp()
it.skipIf(!app)('the installed host renderer preserves the actions callback and consumes extraActions after copy', async () => {
  const source = app.read('node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js')
  // rc.5 minifies the declaration (`const UserMessageNodeView=(0,react.memo)(…)`)
  // and strips the doc comment that used to end the slice. The next surviving
  // declaration (ContextMessageNodeView) is the end boundary; whitespace is
  // tolerated so the readable rc.1 shape matches too.
  const start = source.search(/const\s+UserMessageNodeView\s*=/)
  expect(start).toBeGreaterThan(0)
  const endOffset = source.slice(start + 1).search(/const\s+ContextMessageNodeView\s*=/)
  expect(endOffset).toBeGreaterThan(0)
  const end = start + 1 + endOffset
  const viewSource = source.slice(start, end)
  expect(viewSource).toContain('function UserMessageNodeView(')
  const Original = vm.runInNewContext(viewSource + '\nUserMessageNodeView', {
    react: React, react_jsx_runtime: jsxRuntime, UserStyleBubble: Bubble, MessageIconActions: Actions,
    MessageItem_module_css_default: { actions: 'host-actions' },
  })
  // The installed 0.3.0 user renderer calls `renderSlot` whenever the node
  // carries a messageId. The shadow registration's inject supplies that
  // binding; render through the real host component with the same merged
  // extras a slot owner would hand it, and prove the edit entry still appears.
  const composition = await clientComposition()
  const fiber = composition.ctx.plugin(clientHalf().exports)
  await fiber
  const registration = composition.record.mounts.find((entry) => entry.options.key === 'user')
  const extras = registration.options.inject('s')
  const hostUser = { ...user, data: { ...user.data, messageId: 'm-2' } }
  const renderedSlots = []
  const dom = await mounted(Original, {
    node: hostUser,
    ...extras,
    renderSlot: (slot, owner) => { renderedSlots.push([slot, owner]); return null },
  })
  try {
    const buttons = dom.container.querySelector('[data-original-actions]').querySelectorAll('button')
    expect(buttons[1].getAttribute('aria-label')).toBe('row.edit')
    expect(dom.container.querySelector('[data-original-bubble]')).not.toBeNull()
    expect(renderedSlots).toEqual([['conversation.chat.user-actions', { messageId: 'm-2' }]])
    const actionsStart = source.indexOf('function MessageIconActions(')
    const actionsEnd = source.indexOf('function contentParts(', actionsStart)
    expect(actionsStart).toBeGreaterThan(0)
    expect(actionsEnd).toBeGreaterThan(actionsStart)
    const actionsSource = source.slice(actionsStart, actionsEnd)
    // rc.5 keeps the prop names but minifies the destructured signature's
    // spacing (`extraActions,usageAction`). Same contract, whitespace-tolerant:
    // both are accepted props, and extraActions is a children-array element
    // rendered after the copy action's icon — not merely mentioned somewhere.
    expect(actionsSource).toMatch(/extraActions\s*,\s*usageAction/)
    const copyAt = actionsSource.indexOf('IconCopyOutlineRegular')
    expect(copyAt).toBeGreaterThan(0)
    expect(actionsSource.slice(copyAt)).toMatch(/,\s*extraActions\s*,/)
  } finally { await dom.cleanup(); await fiber.dispose(); app.close?.() }
})
