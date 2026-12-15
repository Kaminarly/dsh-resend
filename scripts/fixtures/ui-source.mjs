/**
 * Extract the exact source spans the browser fixtures render, from the
 * installed host's minified client bundles. Anchors are the surviving function
 * declarations and CSS-module data; a missing anchor throws loudly.
 */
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
      if (c === '\n') throw new Error('unterminated regex in host client bundle at ' + i)
      i += 1
      continue
    }
  }
  throw new Error('unbalanced braces in host client bundle from ' + open)
}

/** The complete `function <name>(...) {...}` span, or a loud error. */
export function functionSource(source, name) {
  const match = new RegExp('function\\s+' + name + '\\s*\\(').exec(source)
  if (!match) throw new Error('宿主客户端函数已变化：找不到 function ' + name)
  const paramsOpen = source.indexOf('(', match.index)
  let depth = 0
  let i = paramsOpen
  for (; i < source.length; i += 1) {
    if (source[i] === '(') depth += 1
    else if (source[i] === ')') {
      depth -= 1
      if (depth === 0) break
    }
  }
  if (depth !== 0) throw new Error('宿主客户端函数参数未闭合：' + name)
  const bodyOpen = source.indexOf('{', i)
  if (bodyOpen < 0) throw new Error('宿主客户端函数没有函数体：' + name)
  return source.slice(match.index, matchBrace(source, bodyOpen) + 1)
}

/** The complete `var/const/let <name> = {...};` declaration. */
export function declarationSource(source, name) {
  const match = new RegExp('(?:var|const|let)\\s+' + name + '\\s*=').exec(source)
  if (!match) throw new Error('宿主客户端声明已变化：找不到 ' + name)
  const open = source.indexOf('{', match.index)
  if (open < 0) throw new Error('宿主客户端声明没有对象体：' + name)
  let end = matchBrace(source, open) + 1
  if (source[end] === ';') end += 1
  return source.slice(match.index, end)
}

/** The text of a CSS-module stylesheet carried in the module's meta block. */
export function metaStylesheet(source, key) {
  const marker = `"${key}":{text:context=>\``
  const start = source.indexOf(marker)
  if (start < 0) throw new Error('宿主客户端样式表已变化：' + key)
  let i = start + marker.length
  let escaped = false
  for (; i < source.length; i += 1) {
    const c = source[i]
    if (escaped) { escaped = false; continue }
    if (c === '\\') { escaped = true; continue }
    if (c === '`') break
  }
  if (i >= source.length) throw new Error('宿主客户端样式表未闭合：' + key)
  return source.slice(start + marker.length, i)
}
