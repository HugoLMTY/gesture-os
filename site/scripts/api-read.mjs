// Reads the library's own sources and describes their public surface (type Api of src/docs/contract.ts).
// Types are printed from the source text: in CI only site/node_modules exists, so nothing outside src may be resolved.
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const WIDTH = 100
const MAX_DEFAULT = 40
const MAX_TYPE = 80
const MAX_OBJECT = 200
const MAX_KEY_TYPE = 60
const MAX_RETURN = 100

// ---- entries

function readEntries(pkg) {
  return Object.entries(pkg.exports)
    .filter(([, e]) => e.default)
    .map(([key, e]) => ({
      path: `gesture-os${key.slice(1)}`,
      file: join(root, e.default.replace(/^\.\/dist\//, 'src/').replace(/\.js$/, '.ts')),
    }))
}

/** The entry that owns a file: the file itself when it is one, else the index of its folder. */
function ownerOf(entries, file) {
  return (entries.find((e) => e.file === file)
    ?? entries.find((e) => dirname(e.file) === dirname(file) && basename(e.file) === 'index.ts'))?.path
}

function createProgram(files) {
  const options = {
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    allowImportingTsExtensions: true,
    types: [],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  }
  const host = ts.createCompilerHost(options, true)
  // Packages stay unresolved on purpose: the output must not depend on what is installed.
  host.resolveModuleNameLiterals = (literals, from) => literals.map((l) => {
    if (!l.text.startsWith('.')) return { resolvedModule: undefined }
    const file = resolve(dirname(from), l.text)
    return { resolvedModule: existsSync(file) ? { resolvedFileName: file, extension: ts.Extension.Ts } : undefined }
  })
  return ts.createProgram(files, options, host)
}

// ---- source text without comments

function leaves(node, sf, out = []) {
  if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return out
  const children = node.getChildren(sf)
  if (!children.length) {
    if (node.getWidth(sf) > 0) out.push(node)
  } else for (const child of children) leaves(child, sf, out)
  return out
}

/** Starts of type members that follow another one: where a `;` is needed once lines are joined. */
function memberStarts(node, sf, out = new Set()) {
  if (ts.isTypeLiteralNode(node) || ts.isInterfaceDeclaration(node)) {
    node.members.slice(1).forEach((m) => out.add(m.getStart(sf)))
  }
  ts.forEachChild(node, (child) => { memberStarts(child, sf, out) })
  return out
}

/** The text of a node with its comments removed; `one` joins it into a single line. */
function text(node, one = true, until) {
  const sf = node.getSourceFile()
  const full = sf.text
  const tokens = leaves(node, sf).filter((t) => until === undefined || t.getStart(sf) < until)
  const members = one ? memberStarts(node, sf) : new Set()
  let out = ''
  let previous
  for (const token of tokens) {
    const start = token.getStart(sf)
    const value = full.slice(start, token.end)
    if (previous) {
      let gap = full.slice(previous.end, start).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
      const last = out.at(-1)
      if (one && gap.includes('\n')) {
        const glue = '([<'.includes(last) || ')]>'.includes(value[0]) || value[0] === '.' ? '' : ' '
        gap = members.has(start) && !';,'.includes(last) ? `;${glue}` : glue
      }
      if (one && ',;'.includes(last) && ')]>}'.includes(value[0])) {
        out = out.slice(0, -1)
        if (value !== '}') gap = ''
      }
      // A leading `|` or `&` only makes sense on its own line.
      if (one && (value === '|' || value === '&') && '=:(<'.includes(out.trimEnd().at(-1))) continue
      out += gap
    }
    out += value
    previous = token
  }
  if (one) out = out.replace(/([=:(<]) {2,}/g, '$1 ')
  else {
    // Continuation lines lose the indentation of the line the declaration starts on, and no more.
    const start = node.getStart(sf)
    const indent = /^ */.exec(full.slice(full.lastIndexOf('\n', start) + 1, start))[0].length
    out = out.split('\n').map((l, i) => (i ? l.replace(new RegExp(`^ {0,${indent}}`), '') : l).trimEnd()).filter((l) => l.trim()).join('\n')
  }
  return bare(out)
}

const bare = (type) => type.replace(/(typeof )?import\((?:'[^']*'|"[^"]*")\)\.?/g, '')

// ---- comments

const DIVIDER = /-{3,}|={3,}/

/** The comment lines directly above a node: its JSDoc block, else the `//` lines that touch it. */
function commentAbove(sf, pos, start) {
  const ranges = ts.getLeadingCommentRanges(sf.text, pos) ?? []
  const block = []
  let next = start
  for (const range of [...ranges].reverse()) {
    const between = sf.text.slice(range.end, next)
    if (between.split('\n').length > 2) break
    const raw = sf.text.slice(range.pos, range.end)
    if (range.kind === ts.SyntaxKind.MultiLineCommentTrivia) {
      if (raw.startsWith('/**') && !block.length) return raw.slice(3, -2).split('\n').map((l) => l.replace(/^\s*\*(?!\*) ?/, '').trimEnd())
      break
    }
    const line = raw.replace(/^\/+ ?/, '').trimEnd()
    if (DIVIDER.test(line)) break
    block.unshift(line)
    next = range.pos
  }
  return block
}

const FENCE = /^\s*```/
const ITEM = /^\s*(?:[-*•]|\d{1,2}\.)\s/

/** Comment lines to text. A wrapped sentence is joined; `\n` stays before a list item and inside and around a fenced
 *  block, `\n\n` between paragraphs. */
function prose(lines) {
  let out = ''
  let gap = ''
  let fenced = false
  for (const line of lines.flatMap((l) => l.split('\n'))) {
    if (fenced) {
      out += `\n${line}`
      if (FENCE.test(line)) [fenced, gap] = [false, '\n']
    } else if (!line.trim()) {
      if (out) gap = '\n\n'
    } else {
      fenced = FENCE.test(line)
      const breaks = fenced || ITEM.test(line)
      if (out) out += gap || (breaks ? '\n' : ' ')
      out += line.trim().replace(/\s+/g, ' ')
      gap = ''
    }
  }
  return out.replace(/\{@link(?:code|plain)?\s+([^}\s|]+)[^}]*\}/g, '`$1`')
}

/** Lines to plain text and tags. */
function parseComment(lines) {
  const parts = [{ tag: '', lines: [] }]
  for (const line of lines) {
    const tag = /^\s*@(param|returns?|deprecated|default|example)\b\s*(.*)$/.exec(line)
    if (tag) parts.push({ tag: tag[1], lines: [tag[2]] })
    else parts.at(-1).lines.push(line)
  }
  const found = { doc: prose(parts[0].lines), params: new Map() }
  for (const { tag, lines: ls } of parts.slice(1)) {
    const value = prose(ls)
    if (tag === 'param') {
      const m = /^(?:\{[^}]*\}\s*)?\[?([\w.]+)\]?\s*(?:- )?(.*)$/s.exec(value)
      if (m) found.params.set(m[1], m[2])
    } else if (tag.startsWith('return') && value) {
      // After a list or a block, the sentence starts a paragraph of its own.
      const last = found.doc.split('\n').at(-1)
      const gap = ITEM.test(last) || FENCE.test(last) ? '\n\n' : ' '
      found.doc = `${found.doc}${gap}Returns ${value.replace(/^returns?\s+/i, '')}`.trim()
    } else if (tag === 'deprecated') found.deprecated = value || 'Deprecated.'
    else if (tag === 'default') found.default = value
  }
  return found
}

const docOf = (node) => {
  const sf = node.getSourceFile()
  return parseComment(commentAbove(sf, node.pos, node.getStart(sf)))
}

/** The `//` comment after a node on its line, when nothing but punctuation separates them. */
function trailing(node) {
  const m = /^[ \t;,]*\/\/(.*)/.exec(node.getSourceFile().text.slice(node.end))
  return m ? m[1].trim() : ''
}

/** Docs of sibling nodes: a trailing comment speaks for every sibling that shares its line. */
function docsOf(nodes) {
  const line = (n) => n.getSourceFile().getLineAndCharacterOfPosition(n.end).line
  return nodes.map((node) => {
    const found = docOf(node)
    if (!found.doc) found.doc = trailing(nodes.findLast((n) => line(n) === line(node)))
    return found
  })
}

// A value a reader can copy, and one that is recognisably code.
const LITERAL = /^(-?\d|true\b|false\b|null\b|'|`|\[|\{)/
const CODE = /^(Infinity\b|DEFAULT_|\(\) =>|[A-Za-z_$][\w$]*\.[A-Za-z_$])/

/** The default a comment states plainly ("Default true.", "Default: the global window."). */
function statedDefault(doc) {
  const re = /(?:^|[.;(]\s+|\()([Dd])efault(s to| is|:)?\s+((?:`[^`]*`|'[^']*'|\.(?=\S)|\([^()]*(?:\([^()]*\))?[^()]*\)|[^.;()\n])+)/g
  for (const [, capital, link, raw] of doc.matchAll(re)) {
    let value = raw.trim().replace(/[,:]$/, '')
    const literal = LITERAL.test(value)
    // "default long-press delay" is prose; "Default the …" opens a sentence that states one.
    if (!link && !literal && !CODE.test(value) && !(capital === 'D' && value.startsWith('the '))) continue
    // What follows a literal explains it: "true: preventDefault …", "60 KiB (stays under …)".
    const quoted = /^(`[^`]*`|'[^']*')(?=$|[:,]| \()/.exec(value)
    if (quoted) value = quoted[1]
    else if (literal && !/^[`'[{]/.test(value)) value = value.split(/[:,] | \(/)[0]
    value = value.replace(/^`([^`]*)`$/, '$1')
    if (value && value.length <= MAX_DEFAULT) return value
  }
  return undefined
}

// ---- declarations

function reader(checker) {
  const resolved = (symbol) => (symbol && symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)
  /** The declaration a type name points to, inside the library. */
  const declarationOf = (name) => resolved(checker.getSymbolAtLocation(name))?.declarations
    ?.find((d) => (ts.isInterfaceDeclaration(d) || ts.isTypeAliasDeclaration(d)) && d.getSourceFile().fileName.startsWith(join(root, 'src') + sep))

  /** A type as the checker sees it, only when it says something. */
  function inferred(type, at) {
    const out = bare(checker.typeToString(type, at, ts.TypeFormatFlags.NoTruncation))
    return /\bany\b/.test(out) ? undefined : out
  }

  function returnOf(fn) {
    if (fn.type) return text(fn.type)
    const signature = checker.getSignatureFromDeclaration(fn)
    return signature && inferred(checker.getReturnTypeOfSignature(signature), fn)
  }

  /** The return type as a signature writes it. A long object type is laid out one member per line; what nobody
   *  wrote and cannot be laid out that way is too long to read, and stays out. */
  function returnsShown(fn) {
    const returns = returnOf(fn)
    if (!returns || returns.length <= MAX_RETURN) return returns
    return memberLines(returns) ?? (fn.type ? returns : undefined)
  }

  const typeParams = (node) => (node.typeParameters ? `<${node.typeParameters.map((p) => text(p)).join(', ')}>` : '')

  function paramName(p, index, all) {
    if (ts.isIdentifier(p.name)) return p.name.text
    const taken = all.filter((o, i) => i !== index && ts.isIdentifier(o.name)).map((o) => o.name.text)
    return taken.includes('options') ? `options${index + 1}` : 'options'
  }

  function paramText(p, index, all) {
    if (ts.isIdentifier(p.name)) return text(p)
    const type = p.type ? `: ${text(p.type)}` : ''
    const init = p.initializer ? ` = ${text(p.initializer)}` : ''
    return `${p.dotDotDotToken ? '...' : ''}${paramName(p, index, all)}${p.questionToken ? '?' : ''}${type}${init}`
  }

  function params(fn, tags) {
    const list = fn.parameters.filter((p) => p.name.getText() !== 'this')
    const docs = docsOf([...list])
    return list.map((p, i) => {
      const name = (p.dotDotDotToken ? '...' : '') + paramName(p, i, list)
      const type = p.type ? text(p.type) : inferred(checker.getTypeAtLocation(p), p) ?? ''
      const doc = tags.params.get(name.replace(/^\.\.\./, '')) ?? docs[i].doc
      const init = p.initializer && text(p.initializer)
      const def = init && init.length <= MAX_DEFAULT ? init : p.initializer ? undefined : statedDefault(doc)
      return { name, type, optional: !!(p.questionToken || p.initializer), ...(def !== undefined && { default: def }), doc }
    })
  }

  function functionSignature(name, fn) {
    const list = fn.parameters.map((p, i) => paramText(p, i, fn.parameters))
    // An inferred type over several lines is left to the Returns section.
    const shown = returnsShown(fn)
    const returns = !fn.type && shown?.includes('\n') ? undefined : shown
    const head = `function ${name}${typeParams(fn)}(`
    const tail = `)${returns ? `: ${returns}` : ''}`
    const line = head + list.join(', ') + tail
    return (head + list.join(', ') + tail.split('\n')[0]).length <= WIDTH || !list.length ? line : `${head}\n${list.map((p) => `  ${p}`).join(',\n')}\n${tail}`
  }

  const methodType = (fn) => `${typeParams(fn)}(${fn.parameters.map((p, i) => paramText(p, i, fn.parameters)).join(', ')}) => ${returnOf(fn) ?? 'void'}`

  // ---- members

  const nameOf = (node) => (ts.isStringLiteral(node) ? node.text : text(node))

  function member(node, found) {
    const flags = ts.getCombinedModifierFlags(node)
    if (flags & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) return
    if (node.name && ts.isPrivateIdentifier(node.name)) return
    let name, type
    let method = false
    if (ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) {
      name = nameOf(node.name)
      type = node.type ? text(node.type) : inferred(checker.getTypeAtLocation(node), node) ?? ''
    } else if (ts.isMethodSignature(node) || ts.isMethodDeclaration(node)) {
      [name, type, method] = [nameOf(node.name), methodType(node), true]
    } else if (ts.isCallSignatureDeclaration(node)) {
      [name, type, method] = ['(call)', methodType(node), true]
    } else if (ts.isConstructSignatureDeclaration(node)) {
      [name, type, method] = ['(new)', methodType(node), true]
    } else if (ts.isGetAccessor(node)) {
      [name, type] = [nameOf(node.name), returnOf(node) ?? '']
    } else if (ts.isIndexSignatureDeclaration(node)) {
      [name, type] = [`[${text(node.parameters[0])}]`, text(node.type)]
    } else return
    // A method's "(default true)" speaks of one of its parameters; only "Default: …" speaks of the method.
    const def = found.default ?? (!method || /default:/i.test(found.doc) ? statedDefault(found.doc) : undefined)
    const readonly = !!(flags & ts.ModifierFlags.Readonly)
      || (ts.isGetAccessor(node) && !node.parent.members.some((m) => ts.isSetAccessor(m) && m.name.getText() === node.name.getText()))
    return { name, type, method, optional: !!node.questionToken, readonly, ...(def !== undefined && { default: def }), doc: found.doc }
  }

  /** The nodes that carry members: an interface, a class, or a type alias of an object literal. */
  function bodyOf(decl) {
    if (ts.isInterfaceDeclaration(decl) || ts.isClassDeclaration(decl)) return decl.members
    if (ts.isTypeAliasDeclaration(decl) && ts.isTypeLiteralNode(decl.type)) return decl.type.members
    return undefined
  }

  const literals = (node) => (ts.isUnionTypeNode(node) ? node.types : [node])
    .flatMap((t) => (ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal) ? [t.literal.text] : []))

  const resolving = new Set()

  /** `save: Core['save']` is described by `Core`'s own `save` (all of its overloads). */
  function byReference(node, data) {
    const type = (ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) && node.type
    if (!type || !ts.isIndexedAccessTypeNode(type) || !ts.isTypeReferenceNode(type.objectType)
      || type.objectType.typeArguments || resolving.has(node)) return [data]
    const index = type.indexType
    const target = declarationOf(type.objectType.typeName)
    if (!target || !ts.isLiteralTypeNode(index) || !ts.isStringLiteral(index.literal)) return [data]
    resolving.add(node)
    const found = collect(target).filter((m) => m.data.name === index.literal.text)
    resolving.delete(node)
    if (!found.length) return [data]
    return found.map(({ data: other }) => {
      const def = data.default ?? other.default
      return {
        name: data.name,
        type: other.type,
        method: other.method,
        optional: data.optional,
        readonly: data.readonly || other.readonly,
        ...(def !== undefined && { default: def }),
        doc: data.doc || other.doc,
      }
    })
  }

  /** Own members then inherited ones, each as { node, data, owner }. */
  function collect(decl, seen = new Set()) {
    if (seen.has(decl)) return []
    seen.add(decl)
    const nodes = [...(bodyOf(decl) ?? [])]
    const docs = docsOf(nodes)
    const own = nodes.flatMap((node, i) => {
      const data = member(node, docs[i])
      return data ? byReference(node, data).map((d) => ({ node, data: d, owner: decl })) : []
    })
    const names = new Set(own.map((m) => m.data.name))
    for (const clause of decl.heritageClauses ?? []) {
      if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue
      for (const heritage of clause.types) {
        let [expression, args, utility] = [heritage.expression, heritage.typeArguments, heritage.expression.getText()]
        let keys
        if (['Omit', 'Pick', 'Partial', 'Readonly'].includes(utility) && args?.[0] && ts.isTypeReferenceNode(args[0])) {
          keys = args[1] && literals(args[1])
          expression = args[0].typeName
        }
        const base = declarationOf(expression)
        if (!base) continue
        const inherited = collect(base, seen).filter((m) => !names.has(m.data.name)
          && (utility !== 'Omit' || !keys.includes(m.data.name)) && (utility !== 'Pick' || keys.includes(m.data.name)))
        for (const m of inherited) {
          const data = { ...m.data, from: m.data.from ?? m.owner.name.text }
          if (utility === 'Partial') data.optional = true
          if (utility === 'Readonly') data.readonly = true
          own.push({ node: m.node, data, owner: m.owner })
        }
        for (const m of inherited) names.add(m.data.name)
      }
    }
    return own
  }

  // ---- events

  /** Follows aliases to the node that says what a type is. */
  function follow(type) {
    while (type) {
      if (ts.isParenthesizedTypeNode(type)) type = type.type
      else if (ts.isTypeReferenceNode(type)) {
        const decl = declarationOf(type.typeName)
        if (!decl || !ts.isTypeAliasDeclaration(decl)) return type
        type = decl.type
      } else return type
    }
    return type
  }

  /** `X['on']`: the declaration of X. */
  const indexed = (type) => (type && ts.isIndexedAccessTypeNode(type) && ts.isTypeReferenceNode(type.objectType)
    ? declarationOf(type.objectType.typeName) : undefined)

  function handlerArgument(param) {
    const fn = follow(param?.type)
    if (!fn || !ts.isFunctionTypeNode(fn)) return ''
    const first = fn.parameters[0]?.type
    return first ? text(first) : ''
  }

  /** The names of a union, each with the comment written next to it. */
  function unionNames(union) {
    const parts = ts.isUnionTypeNode(union) ? [...union.types] : [union]
    const docs = docsOf(parts)
    const names = []
    for (const [i, part] of parts.entries()) {
      const inner = follow(part)
      if (ts.isUnionTypeNode(inner) && inner !== part) {
        const nested = unionNames(inner)
        if (!nested) return
        names.push(...nested)
      } else if (ts.isLiteralTypeNode(inner) && ts.isStringLiteral(inner.literal)) {
        names.push({ name: inner.literal.text, doc: docs[i].doc })
      } else return
    }
    return names
  }

  /** `Extract<U, { type: T }>`: one event per member of U that has a literal `type`. */
  function discriminated(union) {
    const sf = union.getSourceFile()
    const parts = ts.isUnionTypeNode(union) ? [...union.types] : [union]
    return parts.flatMap((part, i) => {
      // The comment of a member sits before its `|`, out of reach of the node's own leading trivia.
      const gap = sf.text.slice(i ? parts[i - 1].end : union.pos, part.getStart(sf))
      const comments = [...gap.matchAll(/\/\*\*([\s\S]*?)\*\/\s*\|?\s*$/g)][0]?.[1]
      const doc = comments ? parseComment(comments.split('\n').map((l) => l.replace(/^\s*\* ?/, '').trimEnd())).doc : docOf(part).doc
      let node = part
      while (ts.isParenthesizedTypeNode(node)) node = node.type
      const literalsOf = (ts.isIntersectionTypeNode(node) ? [...node.types] : [node]).flatMap((t) => {
        const body = follow(t)
        if (!ts.isTypeLiteralNode(body)) return []
        const tag = body.members.find((m) => m.name?.getText() === 'type')
        return tag?.type ? literals(tag.type) : []
      })
      return literalsOf.map((name) => ({ name, type: text(node), doc }))
    })
  }

  function eventsOfOn(on) {
    const first = on.parameters[0]?.type
    if (!first) return []
    const generic = ts.isTypeReferenceNode(first) && on.typeParameters?.find((p) => p.name.text === first.typeName.getText())
    if (generic) {
      const constraint = generic.constraint && follow(generic.constraint)
      if (constraint && ts.isTypeOperatorNode(constraint) && constraint.operator === ts.SyntaxKind.KeyOfKeyword
        && ts.isTypeReferenceNode(constraint.type)) {
        const map = declarationOf(constraint.type.typeName)
        return map ? collect(map).map((m) => ({ name: m.data.name, type: m.data.type, doc: m.data.doc })) : []
      }
      if (constraint && ts.isIndexedAccessTypeNode(constraint) && ts.isTypeReferenceNode(constraint.objectType)) {
        const union = declarationOf(constraint.objectType.typeName)
        return union && ts.isTypeAliasDeclaration(union) ? discriminated(union.type) : []
      }
      // A union spelled out next to its map of payloads: `fn: (e: XEvents[T]) => void`.
      const fn = follow(on.parameters[1]?.type)
      const payload = fn && ts.isFunctionTypeNode(fn) ? fn.parameters[0]?.type : undefined
      const map = indexed(payload)
      if (!map || !constraint) return []
      const members = new Map(collect(map).map((m) => [m.data.name, m.data]))
      return (unionNames(constraint) ?? []).map(({ name, doc }) =>
        ({ name, type: members.get(name)?.type ?? '', doc: members.get(name)?.doc || doc }))
    }
    const type = handlerArgument(on.parameters[1])
    return (unionNames(first) ?? []).map(({ name, doc }) => ({ name, type, doc }))
  }

  function eventsOf(members, seen = new Set()) {
    const ons = members.filter((m) => m.data.name === 'on' && !seen.has(m.node))
    return ons.flatMap((m) => {
      seen.add(m.node)
      if (ts.isPropertySignature(m.node)) {
        const target = indexed(m.node.type)
        return target ? eventsOf(collect(target), seen) : []
      }
      if (!ts.isMethodSignature(m.node)) return []
      const events = eventsOfOn(m.node)
      // An overload's comment documents its own event.
      return ons.length > 1 ? events.map((e) => ({ ...e, doc: m.data.doc || e.doc })) : events
    })
  }

  // ---- symbols

  function initializerOf(node) {
    while (node && (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)
      || (ts.isCallExpression(node) && node.expression.getText() === 'Object.freeze'))) {
      node = ts.isCallExpression(node) ? node.arguments[0] : node.expression
    }
    return node
  }

  const functionOf = (decl) => {
    const init = ts.isVariableDeclaration(decl) && initializerOf(decl.initializer)
    return init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) ? init : undefined
  }

  /** The type shown for one key of a constant: what is written when short, else what it is. */
  function keyType(node, declared) {
    const source = text(node)
    if (source.length <= MAX_KEY_TYPE) return source
    if (declared && declared.length <= MAX_KEY_TYPE) return declared
    const type = inferred(checker.getBaseTypeOfLiteralType(checker.getTypeAtLocation(node)), node)
    if (type && type.length <= MAX_KEY_TYPE && !type.startsWith('{') && !type.includes('...')) return type
    const value = initializerOf(node)
    if (ts.isObjectLiteralExpression(value)) return '{ … }'
    if (ts.isArrayLiteralExpression(value)) return '[ … ]'
    return ts.isArrowFunction(value) || ts.isFunctionExpression(value) ? '(…) => …' : '…'
  }

  /** The object a `...NAME` spreads, when it is a constant of the library. */
  function spreadOf(expression) {
    const decl = resolved(checker.getSymbolAtLocation(expression))?.valueDeclaration
    const init = decl && ts.isVariableDeclaration(decl) ? initializerOf(decl.initializer) : undefined
    return init && ts.isObjectLiteralExpression(init) ? init : undefined
  }

  /** The top-level keys of an object literal, in the order an object would have them. `declared`: the members of the
   *  constant's type, which document the keys the literal says nothing about. */
  function keysOf(object, declared, out = new Map(), seen = new Set()) {
    seen.add(object)
    const docs = docsOf([...object.properties])
    for (const [i, property] of object.properties.entries()) {
      if (ts.isSpreadAssignment(property)) {
        const other = spreadOf(property.expression)
        if (other && !seen.has(other)) keysOf(other, declared, out, seen)
        continue
      }
      const name = nameOf(property.name)
      const known = declared.get(name)
      const type = ts.isPropertyAssignment(property) ? keyType(property.initializer, known?.type)
        : ts.isShorthandPropertyAssignment(property) ? keyType(property.name, known?.type) : '(…) => …'
      const doc = docs[i].doc || afterValue(known?.doc ?? '', type)
      out.set(name, { name, type, method: false, optional: false, readonly: true, doc, own: !!docs[i].doc })
    }
    return out
  }

  /** "8: gap kept…" next to the value 8 says it twice: "Gap kept…". */
  function afterValue(doc, value) {
    const bare = value.replace(/^'(.*)'$/, '$1')
    const opening = [value, bare].find((v) => doc === v || doc.startsWith(`${v}: `))
    if (opening === undefined) return doc
    const rest = doc.slice(opening.length + 2)
    return rest.charAt(0).toUpperCase() + rest.slice(1)
  }

  function declaredMembers(type) {
    const node = type && ts.isTypeReferenceNode(type) ? declarationOf(type.typeName) : undefined
    return new Map(node ? collect(node).map((m) => [m.data.name, m.data]) : [])
  }

  function symbol(name, declarations) {
    const decl = declarations.find((d) => ts.isFunctionDeclaration(d) || ts.isVariableDeclaration(d) || ts.isClassDeclaration(d))
      ?? declarations.find((d) => ts.isInterfaceDeclaration(d) || ts.isTypeAliasDeclaration(d))
    if (!decl) throw new Error(`api: cannot describe ${name}`)
    const sf = decl.getSourceFile()
    const isFunction = ts.isFunctionDeclaration(decl)
    const overloads = isFunction ? declarations.filter((d) => ts.isFunctionDeclaration(d) && !d.body) : []
    const fn = isFunction ? decl : functionOf(decl)
    const statement = ts.isVariableDeclaration(decl) ? decl.parent.parent : decl
    const documented = [statement, ...declarations.filter((d) => d !== decl && ts.isFunctionDeclaration(d))]
    const comment = documented.map(docOf).find((c) => c.doc || c.deprecated) ?? docOf(statement)
    const out = { name, kind: 'const', doc: comment.doc, signature: '' }
    const at = {
      file: relative(root, sf.fileName).split(sep).join('/'),
      line: sf.getLineAndCharacterOfPosition(statement.getStart(sf)).line + 1,
    }
    const extra = {}

    if (fn) {
      out.kind = 'function'
      const shapes = overloads.length ? overloads : [fn]
      out.signature = shapes.map((s) => functionSignature(name, s)).join('\n')
      const widest = shapes.reduce((a, b) => (b.parameters.length > a.parameters.length ? b : a))
      extra.params = params(widest, comment)
      const returns = returnsShown(widest)
      if (returns) extra.returns = returns
    } else if (ts.isInterfaceDeclaration(decl) || ts.isClassDeclaration(decl)) {
      out.kind = ts.isClassDeclaration(decl) ? 'class' : 'interface'
      const brace = decl.getChildren(sf).find((c) => c.kind === ts.SyntaxKind.OpenBraceToken)
      out.signature = text(decl, true, brace.getStart(sf)).replace(/^export (default )?/, '')
      const members = collect(decl)
      extra.members = members.map((m) => m.data)
      const bases = (decl.heritageClauses ?? []).filter((c) => c.token === ts.SyntaxKind.ExtendsKeyword)
        .flatMap((c) => c.types.map((t) => text(t)))
      if (bases.length) extra.extends = bases
      if (ts.isInterfaceDeclaration(decl)) {
        const events = eventsOf(members)
        if (events.length) extra.events = events
      }
    } else if (ts.isTypeAliasDeclaration(decl)) {
      out.kind = 'type'
      out.signature = text(decl, false).replace(/^export /, '')
      if (ts.isTypeLiteralNode(decl.type)) extra.members = collect(decl).map((m) => m.data)
    } else {
      let type = decl.type ? text(decl.type) : inferred(checker.getTypeAtLocation(decl.name), decl)
      if (!decl.type && type && (type.length >= MAX_TYPE || type.includes('...'))) type = undefined
      const init = initializerOf(decl.initializer)
      const string = init && ts.isStringLiteralLike(init)
      if (!type && string) type = 'string'
      out.signature = `const ${name}${type ? `: ${type}` : ''}`
      if (init) {
        const value = text(init)
        const object = ts.isObjectLiteralExpression(init)
        const long = value.length > (object || string || ts.isArrayLiteralExpression(init) ? MAX_OBJECT : MAX_TYPE)
        if (!long) extra.value = value
        if (object) {
          const keys = [...keysOf(init, declaredMembers(decl.type)).values()]
          // A short value says it all, unless its keys are commented.
          if (long || keys.some((k) => k.own)) extra.members = keys.map(({ own, ...key }) => key)
        }
      }
    }
    return { ...out, ...at, ...extra, ...(comment.deprecated && { deprecated: comment.deprecated }) }
  }

  // ---- a module's exports

  /** Names in the order they are written, `export *` followed where it stands (the checker's table hoists functions). */
  function order(sf, seen = new Set()) {
    if (seen.has(sf)) return []
    seen.add(sf)
    return sf.statements.flatMap((s) => {
      if (ts.isExportDeclaration(s)) {
        if (s.exportClause && ts.isNamedExports(s.exportClause)) return s.exportClause.elements.map((e) => e.name.text)
        const target = s.moduleSpecifier && checker.getSymbolAtLocation(s.moduleSpecifier)?.valueDeclaration
        return target ? order(target, seen) : []
      }
      const exported = ts.canHaveModifiers(s) && ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
      if (!exported) return []
      if (ts.getCombinedModifierFlags(s) & ts.ModifierFlags.Default) return ['default']
      if (ts.isVariableStatement(s)) return s.declarationList.declarations.map((d) => d.name.getText())
      return s.name ? [s.name.text] : []
    })
  }

  function exportsOf(sf) {
    const module = checker.getSymbolAtLocation(sf)
    const table = new Map(checker.getExportsOfModule(module).map((s) => [s.name, s]))
    const names = new Set([...order(sf).filter((n) => table.has(n)), ...table.keys()])
    return [...names].map((exportName) => {
      const declarations = resolved(table.get(exportName)).declarations
      const name = exportName === 'default' ? declarations[0].name.text : exportName
      return { name, declarations }
    })
  }

  return { symbol, exportsOf }
}

/** An object type, one member per line; `undefined` for any other type: too long to show. */
function memberLines(type) {
  if (!type.startsWith('{ ') || !type.endsWith(' }')) return undefined
  const body = type.slice(2, -2)
  const lines = []
  let depth = 0
  let last = 0
  for (const match of body.matchAll(/=>|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[([{<]|[)\]}>]|;\s*/g)) {
    if ('([{<'.includes(match[0])) depth++
    else if (')]}>'.includes(match[0])) depth--
    else if (match[0].startsWith(';') && !depth) {
      lines.push(body.slice(last, match.index))
      last = match.index + match[0].length
    }
  }
  lines.push(body.slice(last))
  return `{\n${lines.filter(Boolean).map((line) => `  ${line}`).join('\n')}\n}`
}

/** The `//` comment at the very top of an entry's file. */
function headerOf(sf) {
  const lines = []
  for (const line of sf.text.split('\n')) {
    if (!line.startsWith('//')) break
    lines.push(line.replace(/^\/+ ?/, '').trimEnd())
  }
  return parseComment(lines).doc
}

export function buildApi() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const entries = readEntries(pkg)
  const program = createProgram(entries.map((e) => e.file))
  const { symbol, exportsOf } = reader(program.getTypeChecker())
  return {
    version: pkg.version,
    entries: entries.map((entry) => {
      const sf = program.getSourceFile(entry.file)
      const symbols = exportsOf(sf).map(({ name, declarations }) => {
        const out = symbol(name, declarations)
        const owner = ownerOf(entries, join(root, out.file))
        return owner && owner !== entry.path ? { ...out, from: owner } : out
      })
      return { path: entry.path, doc: headerOf(sf), symbols }
    }),
  }
}
