/**
 * Issue 03's end-to-end Regenerate path: the shipped client bundle renders the
 * regenerate entry beside the installed host's assistant reply, the click goes
 * through the real Gateway client, the host rewinds the round and hands the
 * original prompt back to the agent, replaced rows stay hidden from the
 * assembled Chat while the Session log keeps every original event, and a
 * failed prompt handoff becomes the rewind point's error row whose "Send again"
 * only retries the send.
 */
import { expect, it } from 'vitest'
import { createElement } from 'react'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import vm from 'node:vm'
import { clientHalf } from '../scripts/client-bundle.mjs'
import { clientComposition } from './helpers/client.mjs'
import { hostComposition, dispatchToHost, clientComposition as gatewayClient } from './helpers/gateway.mjs'
import { installedConversationAssembler, assemblerChatSnapshot, installedChatDefinitions } from './helpers/conversation-assembler.mjs'
import { renderDom } from './helpers/render.mjs'
import { resolveTestHostApp } from './helpers/test-host-app.mjs'
import { auditCount, hostState, logOf, measuredFixture, SECOND_PROMPT } from './helpers/host.mjs'
import { memoryConfigForms } from './helpers/preferences.mjs'

async function mounted(agent) {
  const session = measuredFixture()
  const original = logOf(session)
  const h = await hostComposition({
    host: hostState({ session, agent }),
    config: { restrictRegenerateToLastReply: false },
  })
  const calls = []
  const gateway = await gatewayClient((endpoint, payload, signal) => dispatchToHost(h, endpoint, payload.args, signal), endpoint => calls.push(endpoint))
  const c = await clientComposition({
    ctx: gateway,
    configForms: memoryConfigForms({ restrictRegenerateToLastReply: false }),
  })
  const page = clientHalf().exports
  const fiber = c.ctx.plugin(page)
  await fiber
  await new Promise(resolve => setTimeout(resolve, 20))
  const assembler = installedConversationAssembler([
    ...installedChatDefinitions({ turnTail: true }),
    ...c.record.definitions,
  ])
  const regenerate = c.record.mounts.find(entry => entry.options.id === page.ASSISTANT_ACTIONS_ID)
  const rewind = c.record.mounts.find(entry => entry.options.name === 'conversation.chat.node' && entry.options.key === page.REWIND_ROW_KIND)
  expect(regenerate).toBeDefined()
  expect(rewind).toBeDefined()
  const t = c.ctx.get('locale').bind('dsh-resend')
  let chat
  const rows = () => createElement('div', null, [
    ...[...chat.nodes.values()].filter(node => node.visibility !== 'hidden' && node.kind !== page.REWIND_ROW_KIND)
      .map(node => createElement('div', {
        key: node.key,
        'data-chat-anchor-key': node.key,
        'data-node-kind': node.kind,
        'data-seq': node.anchorSeq,
        'data-reply-seq': node.kind === 'turn-tail' ? node.data?.closing?.finalNode?.seq : undefined,
      }, node.kind === 'turn-tail' ? createElement(regenerate.component, {
        sessionId: session.id,
        messageId: node.data?.closing?.finalNode?.messageId,
        t,
        useChat: select => select(chat),
        useSession: select => select({ running: false }),
      }) : null)),
    ...[...chat.nodes.values()].filter(node => node.kind === page.REWIND_ROW_KIND)
      .map(node => createElement(rewind.component, {
        key: node.key,
        node,
        sessionId: session.id,
        t,
        useChat: select => select(chat),
        useSession: select => select({ running: false }),
      })),
  ])
  assembler.replaceWindow(original.map(event => ({ type: 'durable', event })), false)
  chat = assemblerChatSnapshot(assembler)
  const dom = await renderDom(rows())
  const waitFor = async predicate => {
    const deadline = Date.now() + 3000
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error('timed out waiting for the regenerate path')
      await dom.act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
    }
  }
  const appendNew = () => {
    for (const event of logOf(session).slice(original.length)) assembler.append({ type: 'durable', event })
    chat = assemblerChatSnapshot(assembler)
  }
  const close = async () => {
    await dom.cleanup()
    await fiber.dispose()
    await gateway.fiber.dispose()
    await h.ctx.fiber.dispose()
  }
  return { h, session, original, page, t, dom, rows, calls, chatRef: () => chat, waitFor, appendNew, close }
}

it.skipIf(!resolveTestHostApp())('completes regenerate from the assistant reply entry, hides replaced rows and keeps the original log', async () => {
  const page = clientHalf().exports
  const context = await mounted('delivering')
  const { session, original, dom, t, rows, waitFor, appendNew, h, calls, close } = context
  try {
    await waitFor(() => !dom.container.querySelector('[data-reply-seq="9"] button[aria-label="' + t('row.regenerate') + '"]')?.disabled)
    expect(dom.container.querySelector('[data-reply-seq="3"] button[aria-label="' + t('row.regenerate') + '"]').disabled).toBe(false)
    await dom.click(dom.container.querySelector('[data-reply-seq="9"] button[aria-label="' + t('row.regenerate') + '"]'))
    await waitFor(() => h.host.calls.followups === 1)

    expect(h.host.calls.followups).toBe(1)
    expect(h.host.calls.followupInputs[0].content).toEqual([{ type: 'text', text: SECOND_PROMPT }])
    expect(auditCount(session)).toBe(1)
    expect(logOf(session).slice(0, original.length)).toEqual(original)
    expect(session.surface.nodes).toEqual([0, 3, 13, 14])
    expect(calls.filter(endpoint => endpoint === 'resend/replay')).toHaveLength(1)

    appendNew()
    await dom.render(rows())
    const rewindNode = [...context.chatRef().nodes.values()].find(node => node.kind === page.REWIND_ROW_KIND)
    expect(rewindNode).toBeDefined()
    const plan = page.hidePlanFor(context.chatRef(), [], undefined).byCarrier.get(rewindNode.data.carrierSeq)
    expect(dom.container.querySelector('.dsh-resend-row-notice').textContent).toContain(
      t('row.hiddenCount').replace('{count}', String(plan.count)),
    )
    const row = (kind, seq) => [...dom.container.querySelectorAll('[data-chat-anchor-key]')]
      .find(element => element.getAttribute('data-node-kind') === kind &&
        (element.getAttribute('data-seq') === String(seq) || element.getAttribute('data-reply-seq') === String(seq)))
    expect(window.getComputedStyle(row('user', 6)).display).toBe('none')
    expect(window.getComputedStyle(row('assistant-step', 9)).display).toBe('none')
    expect(window.getComputedStyle(row('turn-tail', 9)).display).toBe('none')
    expect(window.getComputedStyle(row('user', 0)).display).not.toBe('none')
    expect(window.getComputedStyle(row('user', 14)).display).not.toBe('none')
    expect(JSON.stringify(logOf(session).slice(0, original.length))).toBe(JSON.stringify(original))
  } finally { await close() }
})

it.skipIf(!resolveTestHostApp())('shows the rewind error row and "Send again" only retries the failed prompt handoff', async () => {
  const context = await mounted('deaf')
  const { session, original, dom, t, rows, waitFor, appendNew, h, calls, close } = context
  try {
    await waitFor(() => !dom.container.querySelector('[data-reply-seq="9"] button[aria-label="' + t('row.regenerate') + '"]')?.disabled)
    await dom.click(dom.container.querySelector('[data-reply-seq="9"] button[aria-label="' + t('row.regenerate') + '"]'))
    await waitFor(() => h.host.calls.followups === 1)

    expect(h.host.calls.followupInputs[0].content).toEqual([{ type: 'text', text: SECOND_PROMPT }])
    expect(auditCount(session)).toBe(1)
    appendNew()
    await dom.render(rows())
    const errorRow = dom.container.querySelector('.dsh-resend-row-error')
    expect(errorRow).not.toBeNull()
    expect(errorRow.textContent).toContain(t('row.resendFailed'))
    expect(dom.container.querySelector('.dsh-resend-row-notice')).toBeNull()

    const beforeRetry = logOf(session)
    h.host.agent.followup = input => {
      h.host.calls.followups += 1
      h.host.calls.followupInputs.push(input)
      h.host.agent.status = 'running'
    }
    await dom.click(dom.container.querySelector('button[aria-label="' + t('row.sendAgain') + '"]'))
    await waitFor(() => h.host.calls.followups === 2)

    expect(h.host.calls.followupInputs[1].content).toEqual([{ type: 'text', text: SECOND_PROMPT }])
    expect(auditCount(session)).toBe(1)
    expect(logOf(session)).toEqual(beforeRetry)
    expect(logOf(session).slice(0, original.length)).toEqual(original)
    expect(calls.filter(endpoint => endpoint === 'resend/replay')).toHaveLength(1)
    expect(calls.at(-1)).toBe('resend/apply')
    await waitFor(() => dom.container.querySelector('.dsh-resend-row-notice') !== null)
    expect(dom.container.querySelector('.dsh-resend-row-error')).toBeNull()
  } finally { await close() }
})

it.skipIf(!resolveTestHostApp())('the installed assistant strip renders the regenerate entry beside the reply through the slot', async () => {
  const app = resolveTestHostApp()
  let dom
  let fiber
  try {
    const source = app.read('node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js')
    expect(typeof source).toBe('string')
    const start = source.indexOf('function assistantText(')
    const end = source.indexOf('function record(', start)
    expect(start).toBeGreaterThan(0)
    expect(end).toBeGreaterThan(start)
    const slice = source.slice(start, end)
    expect(slice).toContain('const TurnTailNodeView=')
    const hostRenderSlot = []
    const TurnTailNodeView = vm.runInNewContext(slice + '\n;TurnTailNodeView', {
      react: React,
      react_jsx_runtime: jsxRuntime,
      MessageIconActions: ({ extraActions }) => createElement('div', { 'data-host-actions': true }, extraActions ?? null),
      TurnUsagePanel: () => null,
      hasAssistantReplyContent: () => false,
    }, { filename: 'dsh-client-ui-chat/lib/client.js (turn-tail slice)' })
    const composition = await clientComposition({
      configForms: memoryConfigForms({ restrictRegenerateToLastReply: true }),
      replyState: () => ({ assistantSeqs: [3, 9], lastReplySeq: 9 }),
    })
    const page = clientHalf().exports
    fiber = composition.ctx.plugin(page)
    await fiber
    await new Promise(resolve => setTimeout(resolve, 20))
    const registration = composition.record.mounts.find(entry => entry.options.id === page.ASSISTANT_ACTIONS_ID)
    expect(registration).toBeDefined()
    const assembler = installedConversationAssembler([
      ...installedChatDefinitions({ turnTail: true }),
      ...composition.record.definitions,
    ])
    assembler.replaceWindow(logOf(measuredFixture()).map(event => ({ type: 'durable', event })), false)
    const chat = assemblerChatSnapshot(assembler)
    const tail = [...chat.nodes.values()].find(node => node.kind === 'turn-tail' && node.data?.closing?.finalNode?.seq === 9)
    expect(tail?.data?.closing?.finalNode.messageId).toBe('a2')
    const snapshot = { nodes: chat.nodes, timeline: { turnOrder: [] }, locations: { getTurn: () => [] } }
    const t = composition.ctx.get('locale').bind('dsh-resend')
    dom = await renderDom(createElement(TurnTailNodeView, {
      node: tail,
      t: key => key,
      openFile() {},
      forkAt() {},
      useAccess: () => false,
      useChat: select => select(snapshot),
      usePerformanceUsage: select => select('simple'),
      renderSlot: (slot, props) => {
        hostRenderSlot.push([slot, props])
        if (slot !== 'conversation.chat.assistant-actions') return null
        return createElement(registration.component, {
          messageId: props.messageId,
          sessionId: 'session-1',
          t,
          useChat: select => select(snapshot),
          useSession: select => select({ running: false }),
        })
      },
    }))
    const actions = hostRenderSlot.filter(([slot]) => slot === 'conversation.chat.assistant-actions')
    expect(actions).toEqual([['conversation.chat.assistant-actions', { messageId: 'a2' }]])
    const button = dom.container.querySelector('[data-host-actions] button[aria-label="' + t('row.regenerate') + '"]')
    expect(button).not.toBeNull()
    const deadline = Date.now() + 3000
    while (button.disabled && Date.now() < deadline) {
      await dom.act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
    }
    expect(button.disabled).toBe(false)
    await dom.click(button)
    expect(composition.calls).toEqual([{ sessionId: 'session-1', targetSeq: 9, op: 'regenerate' }])
  } finally {
    await dom?.cleanup()
    await fiber?.dispose()
    app.close?.()
  }
})
