// Render the installed MenuView itself for visual comparison, without its Composer controller.
import { declarationSource, functionSource, metaStylesheet } from './ui-source.mjs'

export function nativeTriggerMenuFixture(app) {
  const source = app.read('node_modules/@deepseek-ai/dsh-client-ui-input-trigger/lib/client.js')
  if (source === undefined) throw new Error('宿主原生菜单比较入口已变化')
  const menuView = functionSource(source, 'MenuView')
  const viewStart = source.indexOf('const MAX_HEIGHT=400;')
  if (viewStart < 0 || source.indexOf(menuView) < viewStart) throw new Error('宿主原生菜单比较入口已变化')
  const styles = `
    ${declarationSource(source, 'MenuView_module_css_default')}
    const css = ${JSON.stringify(metaStylesheet(source, 'src/client/MenuView.module.css'))};
    const style = document.createElement('style'); style.textContent = css; document.head.append(style);
  `
  const view = source.slice(viewStart, source.indexOf(menuView) + menuView.length)
  return `{
    const react = globalThis.__UI_SEEDS__.react;
    const { createRoot } = globalThis.__UI_SEEDS__['react-dom/client'];
    const _deepseek_ai_dsh_client_ui_primitives_client = globalThis.__UI_SEEDS__['@deepseek-ai/dsh-client-ui-primitives/client'];
    const react_jsx_runtime = { jsx: (type, props, key) => react.createElement(type, { ...props, key }), jsxs: (type, props, key) => react.createElement(type, { ...props, key }) };
    const clsx = (...values) => values.filter(Boolean).join(' ');
    ${styles}
    ${view}
    globalThis.renderNativeTriggerMenu = (kind, candidates, width) => {
      let mount = document.getElementById('native-menu-comparison');
      if (mount) mount.remove();
      mount = document.createElement('div'); mount.id = 'native-menu-comparison';
      mount.style.cssText = 'position:absolute;left:-10000px;top:600px;width:' + width + 'px';
      document.body.appendChild(mount);
      const state = { open: true, highlight: { source: kind, index: 0 }, groups: [{ source: kind, status: 'ready', items: candidates }] };
      const menu = { getSnapshot: () => state, subscribe: () => () => {} };
      const trail = new Map();
      createRoot(mount).render(react.createElement(MenuView, { menu, headers: { getSnapshot: () => trail, subscribe: () => () => {} }, onPick() {}, onCrumb() {}, onHover() {}, onDismiss() {}, t: key => ({ skill: '技能', reference: '文件' })[key] ?? key }));
    };
  }`
}
