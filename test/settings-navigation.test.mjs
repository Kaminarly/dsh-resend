import { expect, it } from 'vitest'
import { createElement } from 'react'
import * as React from 'react'
import * as ReactDOM from 'react-dom'
import * as jsx from 'react/jsx-runtime'
import vm from 'node:vm'
import { clientHalf } from '../scripts/client-bundle.mjs'
import { resolveHostApp } from '../scripts/host-app.mjs'
import { renderDom } from './helpers/render.mjs'

const app = resolveHostApp()
it.skipIf(!app)('preserves the installed settings panel and changes only Message editing to its edit glyph', async () => {
  const source = app.read('node_modules/@deepseek-ai/dsh-client-ui-settings-general/lib/client.js')
  // The 0.2.2-rc.5 bundle is partially minified: spaces around `=` disappear
  // and doc comments are stripped, so the old `/**` end boundary is gone.
  // Slice by the surviving top-level declarations instead, tolerating
  // whitespace so the readable rc.1 shape matches too.
  const iconStart = source.indexOf('function navIcon(')
  const panelStart = source.indexOf('function SettingsPanel(')
  const panelEnd = source.indexOf('function SettingsRoot(', panelStart)
  // navIcon ends where the next surviving declaration (SettingsPanel) begins.
  const iconEnd = panelStart
  expect(iconStart).toBeGreaterThan(0)
  expect(panelStart).toBeGreaterThan(iconStart)
  expect(panelEnd).toBeGreaterThan(panelStart)
  const classMapMatch = source.match(/var SettingsRoot_module_css_default\s*=\s*(\{[\s\S]*?\});/)
  expect(classMapMatch).not.toBeNull()
  const classMap = classMapMatch[1]
  const Gear = (props) => createElement('svg', { ...props, 'data-host-gear': true })
  const Panel = vm.runInNewContext(`const SettingsRoot_module_css_default = ${classMap};\n${source.slice(iconStart, iconEnd)}\n${source.slice(panelStart, panelEnd)}\nSettingsPanel`, {
    react: React, react_dom: ReactDOM, react_jsx_runtime: jsx, clsx: (...values) => values.filter(Boolean).join(' '),
    _deepseek_ai_dsh_client_ui_primitives_client: {
      useModalLayer() {},
      // rc.5 navIcon branches per section id (account/models/agent-presets/
      // plugins/archived-sessions, default gear). SettingsPanel evaluates the
      // fallback for every row eagerly, so every icon navIcon can reference
      // must exist here. They all map to the same Gear stand-in: the gate
      // asserts that the host fallback renders, not which host glyph it is.
      IconSettingsOutlineMedium: Gear, IconCloseOutlineRegular: Gear,
      IconUserOutlineMedium: Gear, IconDataOutlineMedium: Gear,
      IconAgentPresetOutlineMedium: Gear, IconPersonalizationOutlineMedium: Gear,
      IconArchiveOutlineMedium: Gear,
    },
    get document() { return globalThis.document },
  })
  const face = clientHalf().exports
  const selected = []
  const props = { rows: [{ id: 'general', label: '通用设置' }, { id: 'dsh-resend-preferences', label: createElement(face.SettingsNavigationLabel, { text: '消息编辑' }) }], activeId: 'dsh-resend-preferences', onSelect: (id) => selected.push(id), onClose() {},
    renderSlot: (slot, iconProps, options) => slot === 'settings.section.icon' ? (options.only === 'dsh-resend-preferences' ? createElement(face.SettingsNavigationIcon, iconProps) : options.fallback) : '设置',
    renderFactorySlot: (slot, factoryProps) => slot === 'settings.section.view' ? createElement('span', null, factoryProps.id) : null }
  const dom = await renderDom(createElement(Panel, props))
  try {
    // The host nav cell (rc.1 and rc.5 alike) renders an icon slot beside the label. The stub
    // emulates slot semantics: a registered icon for our row (the client half's
    // edit glyph) and the host's own fallback (navIcon gear) for the shipped row.
    const buttons = [...document.body.querySelectorAll('nav button')]
    const editing = buttons.find((button) => button.querySelector('.dsh-resend-settings-nav-label'))
    const general = buttons.find((button) => button.textContent.includes('通用设置'))
    // The glyph now comes from the settings.section.icon seat, not the label:
    // the row shows the edit icon and the label itself carries no svg.
    expect(editing.querySelector('svg[data-icon*="edit-outline"]')).not.toBeNull()
    expect(editing.querySelector('.dsh-resend-settings-nav-label')).not.toBeNull()
    expect(editing.querySelector('.dsh-resend-settings-nav-label svg')).toBeNull()
    expect(general.querySelector('[data-host-gear]')).not.toBeNull()
    expect(document.body.querySelector('[role=dialog]').textContent).toContain('dsh-resend-preferences')
    await dom.click(general)
    expect(selected).toEqual(['general'])
  } finally { await dom.cleanup(); app.close?.() }
})
