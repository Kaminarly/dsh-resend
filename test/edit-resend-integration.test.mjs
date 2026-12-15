/**
 * Issue 02's end-to-end Edit-and-resend path: the shipped client bundle renders
 * the installed host's user row, the temporary editor sends through the real
 * Gateway client, the host rewinds and hands the prompt to the agent, and the
 * conversation continues on the edited text.
 */
import { expect, it } from 'vitest'
import { createElement } from 'react'
import { clientHalf } from '../scripts/client-bundle.mjs'
import { clientComposition } from './helpers/client.mjs'
import { hostComposition, dispatchToHost, clientComposition as gatewayClient } from './helpers/gateway.mjs'
import { installedConversationAssembler, assemblerChatSnapshot, installedChatDefinitions } from './helpers/conversation-assembler.mjs'
import { renderDom } from './helpers/render.mjs'
import { resolveHostApp } from '../scripts/host-app.mjs'
import { auditCount, hostState, logOf, sessionFixture } from './helpers/host.mjs'
import { memoryConfigForms } from './helpers/preferences.mjs'

it.skipIf(!resolveHostApp())('completes edit-and-resend from the client entry through host rewind, prompt handoff and session continuation', async () => {
  const session = sessionFixture()
  const original = logOf(session)
  const h = await hostComposition({
    host: hostState({ session, agent: 'delivering' }),
    config: { restrictEditToLastUserMessage: false },
  })
  const gateway = await gatewayClient((endpoint, payload, signal) => dispatchToHost(h, endpoint, payload.args, signal))
  const c = await clientComposition({
    ctx: gateway,
    configForms: memoryConfigForms({ restrictEditToLastUserMessage: false }),
  })
  const page = clientHalf().exports
  const fiber = c.ctx.plugin(page)
  await fiber
  const assembler = installedConversationAssembler([...installedChatDefinitions(), ...c.record.definitions])
  const registration = c.record.mounts.find(entry => ['user', page.USER_ACTIONS_KIND].includes(entry.options.key))
  let chat
  const rows = () => createElement('div', null, [...chat.nodes.values()].filter(node => node.kind === 'user').map(node =>
    createElement('div', { key: node.key, 'data-user-seq': node.anchorSeq }, createElement(registration.component, {
      ...registration.options.inject(session.id), sessionId: session.id,
      node: registration.options.key === 'user' ? node : { ...node, data: {
        seq: node.anchorSeq, text: page.userMessageText(node.data),
      } },
      t: c.ctx.get('locale').bind('dsh-resend'),
      useChat: select => select(chat), useSession: select => select({ running: false }),
      useInput: select => select(c.record.input), inputActions: { setDraft: text => c.record.draftWrites.push(text) },
    }))))
  assembler.replaceWindow(original.map(event => ({ type: 'durable', event })), false)
  chat = assemblerChatSnapshot(assembler)
  const dom = await renderDom(rows())
  const edited = '编辑重发后的准确中文\n第二行'
  const waitFor = async (predicate) => {
    const deadline = Date.now() + 3000
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error('timed out waiting for the edit-and-resend path')
      await dom.act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
    }
  }
  try {
    const edit = dom.container.querySelector('[data-user-seq="0"] button[aria-label="Edit"]')
    expect(edit).not.toBeNull()
    expect(edit.disabled).toBe(false)
    await dom.click(edit)
    const textarea = dom.container.querySelector('[role="textbox"]')
    expect(textarea).not.toBeNull()
    await dom.change(textarea, edited)
    await dom.key(textarea, 'Enter')
    await waitFor(() => h.host.calls.followups === 1)

    expect(h.host.calls.followups).toBe(1)
    expect(h.host.calls.followupInputs[0].content).toEqual([{ type: 'text', text: edited }])
    expect(auditCount(session)).toBe(1)
    expect(logOf(session).slice(0, original.length)).toEqual(original)
    expect(session.surface.nodes).toHaveLength(2)
    expect(session.surface.nodes.at(-1)).toBeGreaterThan(original.at(-1).seq)

    // The accepted prompt closes the temporary editor and the newly assembled
    // conversation carries the edited user message forward.
    await waitFor(() => dom.container.querySelector('[role="textbox"]') === null)
    for (const event of logOf(session).slice(original.length)) assembler.append({ type: 'durable', event })
    chat = assemblerChatSnapshot(assembler)
    await dom.render(rows())
    expect(dom.container.textContent).toContain(edited)
  } finally {
    await dom.cleanup()
    await fiber.dispose()
    await gateway.fiber.dispose()
    await h.ctx.fiber.dispose()
  }
})
