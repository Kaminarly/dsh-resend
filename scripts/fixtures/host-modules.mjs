/**
 * Materialize the installed Desktop's browser modules for the preview and
 * browser acceptance fixtures.
 *
 * Since 0.3.0 the frontend entry no longer embeds React, React DOM or the
 * primitives package as a ready-made seed table: they arrive as ordinary
 * `__ModuleLoader__` plugin registrations, with React's `provides` mapping
 * exposing `react`, `react-dom`, etc. The fixture needs the same live modules,
 * so it runs those real registration files through a tiny browser-side loader
 * and publishes them under `__UI_SEEDS__`, the shape the fixture scripts read.
 */
const HOST_MODULE_FILES = [
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.rolldown-runtime.js',
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.react.js',
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.react-jsx-runtime.js',
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.react-dom.js',
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.react-dom-client.js',
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.react-virtual.js',
  'node_modules/@deepseek-ai/dsh-client-ui-react/lib/client.js',
  'node_modules/@deepseek-ai/dsh-client-ui-primitives/lib/client.js',
]

export function hostModuleScript(app) {
  const sources = HOST_MODULE_FILES.map((file) => {
    const source = app.read(file)
    if (source === undefined) throw new Error('宿主模块文件缺失：' + file)
    return source
  })
  return `(function () {
  const queue = [];
  window.__ModuleLoader__ = { load(registration) { queue.push(registration) } };
  ${sources.join('\n;\n')}
  const store = {
    defineStore: (spec) => spec,
    createSnapshotStore: (initial) => ({ getSnapshot: () => initial, subscribe: () => () => {}, publish() {} }),
    notifySubscribers() {},
  };
  const applyMetaStyles = (registration) => {
    if (typeof registration.meta !== 'function') return;
    const meta = registration.meta();
    for (const [key, sheet] of Object.entries(meta?.stylesheets ?? {})) {
      const text = typeof sheet.text === 'function' ? sheet.text({ asset: () => 'data:,' }) : sheet.text;
      if (typeof text !== 'string') continue;
      const style = document.createElement('style');
      style.dataset.dshStyle = key;
      style.textContent = text;
      document.head.append(style);
    }
  };
  const chunks = new Map();
  const chunkKey = (id, chunk) => id + '\\u0000' + chunk;
  const chunkOf = (id, name) => chunks.get(chunkKey(id, name));
  const order = [
    ...queue.filter((entry) => entry.chunk === 'client.rolldown-runtime.js'),
    ...queue.filter((entry) => entry.chunk && entry.chunk !== 'client.rolldown-runtime.js'),
    ...queue.filter((entry) => !entry.chunk),
  ];
  const provided = {};
  for (const registration of order) {
    const requireFrom = (name) => {
      if (name.startsWith('./')) {
        const value = chunkOf(registration.id, name.slice(2));
        if (value === undefined) throw new Error('宿主模块分片缺失：' + registration.id + ' ' + name);
        return value;
      }
      if (name === '@deepseek-ai/dsh-client-store') return store;
      if (name in provided) return provided[name];
      throw new Error('宿主模块表缺失：' + name);
    };
    const exported = registration.factory(requireFrom);
    chunks.set(chunkKey(registration.id, registration.chunk ?? '__main__'), exported);
    applyMetaStyles(registration);
    for (const [specifier, provide] of Object.entries(registration.provides ?? {})) {
      provided[specifier] = provide((relative) => chunkOf(registration.id, relative.slice(2)));
    }
  }
  const reactId = '@deepseek-ai/dsh-client-ui-react';
  const primitives = chunks.get(chunkKey('@deepseek-ai/dsh-client-ui-primitives', '__main__'));
  globalThis.__UI_SEEDS__ = {
    react: provided.react,
    'react/jsx-runtime': provided['react/jsx-runtime'],
    'react-dom': provided['react-dom'],
    'react-dom/client': provided['react-dom/client'],
    '@tanstack/react-virtual': provided['@tanstack/react-virtual'],
    '@deepseek-ai/dsh-client-ui-primitives/client': primitives,
    '@deepseek-ai/dsh-client-store': store,
  };
  if (provided.react === undefined || primitives === undefined) {
    throw new Error('宿主浏览器模块装配失败：react 或 primitives 未导出');
  }
  void reactId;
})();`
}
