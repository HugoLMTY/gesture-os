const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// One pass, leftmost wins: comment, string, markup tag, keyword, number, identifier. A quote after a letter is an
// apostrophe, not a string.
const TOKEN =
  /(\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<![:\\])\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|(?<!\p{L})'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|((?<=^[ \t]*)<[A-Za-z][\w.-]*|<\/[A-Za-z][\w.-]*|(?<!=)\/?>(?=\s*(?:$|<\/)))|(?<![\w$.-])(import|from|export|default|const|let|function|return|if|else|for|of|in|async|await|new|type|interface|class|extends|implements|readonly|keyof|typeof|true|false|null|undefined|void)(?![\w$-])|(?<![\w$#.-])(\d+(?:\.\d+)?)(?![\w$])|((?<![\w$.])[A-Za-z_$][\w$]*)/gmu

const KINDS = ['com', 'str', 'tag', 'key', 'num']

/** The address of the page a name has, if any. */
export type Linker = (name: string) => string | undefined

/**
 * Escaped HTML of `code`: names the linker knows become links, the rest gets colour spans when `colours` is set. A name
 * followed by `:` is a property or a parameter, not a reference.
 */
export function highlight(code: string, link?: Linker, colours = true): string {
  const markup = /^\s*</.test(code)
  let html = ''
  let last = 0
  for (const match of code.matchAll(TOKEN)) {
    const group = match.slice(1).findIndex((g) => g !== undefined)
    const end = match.index + match[0].length
    const kind = KINDS[group]
    let out = escape(match[0])
    if (!kind) {
      const href = link && !/^\s*\??:/.test(code.slice(end)) ? link(match[0]) : undefined
      if (href) out = `<a class="s-ref" href="${escape(href)}">${out}</a>`
    } else if (colours && (kind !== 'tag' || markup)) out = `<span class="s-tk-${kind}">${out}</span>`
    html += escape(code.slice(last, match.index)) + out
    last = end
  }
  return html + escape(code.slice(last))
}
