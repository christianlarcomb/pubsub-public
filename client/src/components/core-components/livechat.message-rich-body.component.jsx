// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { Children, Fragment, cloneElement, isValidElement, useContext, useMemo } from 'react'
import PropTypes from 'prop-types'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import styled, { ThemeContext, css, keyframes } from 'styled-components'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import CopySVG from '../../assets/svgs/copy-alt.svg?react'
import { emitNotificationEvent } from '../event-components/index.jsx'

/** Max height for fenced code block (outer column scrolls vertically). */
const LIVECHAT_FENCED_CODE_MAX_HEIGHT_PX = 280

/** oneDark includes a #282c34-style surface on `hljs`; keep token colors, drop nested panel fill.
 *  Force overflow visible on token rules so Prism does not create a second scroll layer. */
const LIVECHAT_CODE_PRISM_STYLE = (() => {
  const base = { ...oneDark }
  const stripBg = (key) => {
    if (!base[key] || typeof base[key] !== 'object') return
    base[key] = { ...base[key], background: 'transparent' }
  }
  stripBg('hljs')
  stripBg('pre[class*="language-"]')
  for (const key of Object.keys(base)) {
    const v = base[key]
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue
    base[key] = { ...v, overflow: 'visible', overflowX: 'visible', overflowY: 'visible' }
  }
  return base
})()

const LIVECHAT_COMPLETE_LEADING_FENCE = /^\s*```[^\n`]*\n([\s\S]*?)\n```[ \t]*(?:\n|$)/

/** Leading optional whitespace then three backticks (``` or ```lang). */
const LIVECHAT_LEADING_FENCE = /^\s*```/

/**
 * True when the raw message is intended to use a GFM fenced code block: it must start (after optional
 * leading whitespace) with ``` on the full string. RS-prefixed lines never use this path.
 */
export function livechatHasFencedCodeBlock (text) {
  if (typeof text !== 'string' || text.length < 5 || !text.includes('```')) return false
  if (!LIVECHAT_LEADING_FENCE.test(text)) return false
  const match = LIVECHAT_COMPLETE_LEADING_FENCE.exec(text)
  return Boolean(match?.[1]?.trim())
}

/** If the message does not start with a fence, escape ``` so markdown renders them as literal ticks. */
export function livechatEscapeFencedCodeUnlessLeading (text) {
  if (typeof text !== 'string') return text
  if (livechatHasFencedCodeBlock(text)) return text
  return text.replace(/```/g, '\\`\\`\\`')
}

/** Motion + glow stack, then single motion, then single glow (case-sensitive). */
const RS_PREFIX_COMBINED = /^(wave|scroll|slide):(glow1|glow2|glow3):\s([\s\S]*)$/
const RS_PREFIX_MOTION = /^(wave|scroll|slide):\s([\s\S]*)$/
const RS_PREFIX_GLOW = /^(glow1|glow2|glow3):\s([\s\S]*)$/

/** @returns {{ motion: (null|'wave'|'scroll'|'slide'), glow: (null|'glow1'|'glow2'|'glow3'), body: string } | null} */
export function parseLivechatRsPrefix (text) {
  if (typeof text !== 'string') return null
  let m = RS_PREFIX_COMBINED.exec(text)
  if (m) return { motion: m[1], glow: m[2], body: m[3] }
  m = RS_PREFIX_MOTION.exec(text)
  if (m) return { motion: m[1], glow: null, body: m[2] }
  m = RS_PREFIX_GLOW.exec(text)
  if (m) return { motion: null, glow: m[1], body: m[2] }
  return null
}

const rsWaveCharKeyframes = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
`

const rsScrollKeyframes = keyframes`
  0% { transform: translateX(6px); }
  50% { transform: translateX(-6px); }
  100% { transform: translateX(6px); }
`

const rsSlideKeyframes = keyframes`
  0%, 100% { transform: translateY(0); }
  33% { transform: translateY(-5px); }
  66% { transform: translateY(5px); }
`

const rsGlow1Keyframes = keyframes`
  0%, 100% { color: #ffff00; }
  25% { color: #ff0000; }
  50% { color: #00ffff; }
  75% { color: #00ff00; }
`

const rsGlow2Keyframes = keyframes`
  0%, 100% { color: #ff00ff; }
  25% { color: #ffff00; }
  50% { color: #ffffff; }
  75% { color: #00ffff; }
`

const rsGlow3Keyframes = keyframes`
  0%, 100% { color: #ffffff; }
  20% { color: #ffff00; }
  40% { color: #ff0000; }
  60% { color: #00ff00; }
  80% { color: #00ffff; }
`

const RS_GLOW_KEYFRAMES = {
  glow1: rsGlow1Keyframes,
  glow2: rsGlow2Keyframes,
  glow3: rsGlow3Keyframes
}

const RS_BLOCK_MOTION_KEYFRAMES = {
  scroll: rsScrollKeyframes,
  slide: rsSlideKeyframes
}

/** Block-level motion + glow (excludes wave; per-char wave + glow uses glow only here). */
function rsProseBlockAnimationCss ($motion, $glow) {
  const mot = $motion && $motion !== 'wave' ? $motion : null
  const g = $glow || null
  if (!mot && !g) return ''
  if (mot && g) {
    const motionTiming = mot === 'slide' ? '0.85s linear infinite' : '2.4s ease-in-out infinite'
    return css`
      animation: ${RS_GLOW_KEYFRAMES[g]} 2.8s linear infinite, ${RS_BLOCK_MOTION_KEYFRAMES[mot]} ${motionTiming};
    `
  }
  if (g) {
    return css`animation: ${RS_GLOW_KEYFRAMES[g]} 2.8s linear infinite;`
  }
  const motionTiming = mot === 'slide' ? '0.85s linear infinite' : '2.4s ease-in-out infinite'
  return css`animation: ${RS_BLOCK_MOTION_KEYFRAMES[mot]} ${motionTiming};`
}

/** Per-glyph vertical wave (OSRS-style); whole message is not translated as one block. */
const RsWaveChar = styled.span`
  display: inline-block;
  animation: ${rsWaveCharKeyframes} 1.05s ease-in-out infinite;
  animation-delay: ${p => p.$charIndex * 0.052}s;
  transform-origin: 50% 88%;

  @media (prefers-reduced-motion: reduce) {
    animation: none !important;
    animation-delay: 0s !important;
  }
`

const PRISM_LANG_ALIASES = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  rb: 'ruby',
  sh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  rs: 'rust',
  go: 'go',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cxx: 'cpp',
  cs: 'csharp',
  kt: 'kotlin',
  swift: 'swift',
  json: 'json',
  bash: 'bash',
  zsh: 'bash',
  shell: 'bash'
}

const PRISM_SAFE = new Set([
  'javascript', 'typescript', 'jsx', 'tsx', 'json', 'css', 'bash', 'python', 'markdown',
  'rust', 'go', 'c', 'cpp', 'csharp', 'java', 'kotlin', 'swift', 'ruby', 'php', 'sql',
  'yaml', 'xml', 'docker', 'diff', 'text', 'plaintext'
])

function prismLanguageFromClassName (className) {
  const m = /language-([\w#.+-]+)/.exec(className || '')
  if (!m) return 'text'
  const raw = m[1].toLowerCase()
  const id = PRISM_LANG_ALIASES[raw] || raw
  if (PRISM_SAFE.has(id)) return id
  if (PRISM_SAFE.has(raw)) return raw
  return 'text'
}

function codeFenceLabelFromClassName (className) {
  const m = /language-([\w#.+-]+)/.exec(className || '')
  return m ? m[1] : 'text'
}

function codeFenceMetaFromNode (node) {
  const meta = node?.data?.meta || node?.properties?.meta || node?.properties?.metastring
  return typeof meta === 'string' ? meta.trim() : ''
}

function remarkLivechatCodeFenceMeta () {
  return (tree) => {
    const visit = (node) => {
      if (!node || typeof node !== 'object') return
      if (node.type === 'code' && node.meta) {
        node.data = node.data || {}
        node.data.hProperties = {
          ...(node.data.hProperties || {}),
          meta: node.meta
        }
      }
      if (Array.isArray(node.children)) node.children.forEach(visit)
    }

    visit(tree)
  }
}

const RichRoot = styled.div`
  display: ${p => p.$inlineFlow ? 'inline' : 'block'};
  font-size: ${p => p.$inlineFlow ? 'inherit' : '14px'};
  font-weight: 300;
  line-height: ${p => p.$inlineFlow ? '18px' : '1.45'};
  word-break: break-word;
  user-select: text;
  min-width: 0;
  width: ${p => p.$inlineFlow ? 'auto' : '100%'};

  & p {
    display: ${p => p.$inlineFlow ? 'inline' : 'block'};
    margin: ${p => p.$inlineFlow ? '0' : '0.2em 0'};
    white-space: pre-wrap;
  }

  & p + p::before {
    content: ${p => p.$inlineFlow ? "'\\A\\A'" : "''"};
  }

  & p:first-child {
    margin-top: 0;
  }

  & p:last-child {
    margin-bottom: 0;
  }

  & ul,
  & ol {
    margin: 0.25em 0 0.25em 1.1em;
    padding: 0;
  }

  & blockquote {
    margin: 0.25em 0;
    padding-left: 8px;
    border-left: 2px solid ${p => p.theme.ashBay};
    opacity: 0.9;
  }
`

const InlineCodeChip = styled.code.attrs({ 'data-livechat-no-wave': '1' })`
  display: inline;
  vertical-align: baseline;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
  font-size: 12px;
  font-weight: 400;
  line-height: inherit;
  color: ${p => p.theme.textino};
  background-color: ${p => p.theme.atmosphericBay};
  padding: 2px 3px;
  border-radius: 4px;
  white-space: break-spaces;
`

const CodeBlockHeader = styled.div`
  position: sticky;
  top: 0;
  z-index: 1;
  flex-shrink: 0;
  align-self: stretch;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 5px 6px 10px;
  border-bottom: 1px solid ${p => p.theme.ashBay}80;
`

const CodeBlockMeta = styled.div`
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
  font-size: 11px;
  line-height: 1.2;
`

const CodeLanguage = styled.span`
  color: ${p => p.theme.textino};
`

const CodeMetaText = styled.span`
  color: ${p => p.theme.ashBay};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const CodeCopyButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  width: 24px;
  flex: 0 0 auto;
  padding: 0;
  border-style: none;
  border-radius: 6px;
  background: transparent;
  cursor: pointer;

  &:hover {
    background: ${p => p.theme.textino}18;
  }
`

/** Horizontal scroll for source only; header stays fixed on X (sibling in outer column). */
const FencedCodeBodyXScroll = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  overflow-x: auto;
  overflow-y: visible;

  .react-syntax-highlighter,
  .react-syntax-highlighter * {
    overflow: visible !important;
  }
`

/** Extends `fencedCodeBacking`: vertical scroll + clip X so the language row does not pan sideways. */
const fencedCodeScrollRootByBacking = new Map()
function getFencedCodeScrollRoot (Backing) {
  let Comp = fencedCodeScrollRootByBacking.get(Backing)
  if (!Comp) {
    Comp = styled(Backing).attrs({
      'data-livechat-fenced': '1',
      'data-livechat-no-wave': '1',
      'data-swipe-ignore': true
    })`
      display: flex;
      flex-direction: column;
      max-height: ${LIVECHAT_FENCED_CODE_MAX_HEIGHT_PX}px;
      overflow-x: hidden;
      overflow-y: auto;
      min-width: 0;
      width: 100%;
      box-sizing: border-box;
    `
    fencedCodeScrollRootByBacking.set(Backing, Comp)
  }
  return Comp
}

const RsEffectProse = styled.div`
  box-sizing: border-box;
  min-width: 0;
  width: ${p => p.$inlineFlow ? 'auto' : '100%'};
  font-family: 'runescape-chat-bold-07', fantasy, serif;
  font-size: 16px;
  font-weight: 400;
  line-height: ${p => p.$inlineFlow ? '18px' : '1.45'};
  color: #ffff00;
  text-shadow: 1px 1px 0 #000000;

  ${p => rsProseBlockAnimationCss(p.$motion, p.$glow)}

  & ${InlineCodeChip},
  & [data-livechat-fenced] {
    animation: none !important;
  }

  & ${InlineCodeChip} {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace !important;
    font-size: 12px !important;
    font-weight: 400 !important;
    color: ${p => p.theme.textino} !important;
    background-color: ${p => p.theme.atmosphericBay} !important;
    text-shadow: none !important;
  }

  & [data-livechat-fenced] * {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace !important;
    text-shadow: none !important;
  }

  & [data-livechat-fenced] ${CodeBlockHeader},
  & [data-livechat-fenced] ${CodeBlockMeta},
  & [data-livechat-fenced] ${CodeLanguage},
  & [data-livechat-fenced] ${CodeMetaText},
  & [data-livechat-fenced] ${CodeCopyButton},
  & [data-livechat-fenced] ${FencedCodeBodyXScroll} {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace !important;
    animation: none !important;
  }

  & [data-livechat-fenced] ${CodeLanguage} {
    color: ${p => p.theme.textino} !important;
  }

  & [data-livechat-fenced] ${CodeMetaText} {
    color: ${p => p.theme.ashBay} !important;
  }

  & .react-syntax-highlighter,
  & .react-syntax-highlighter * {
    animation: none !important;
    text-shadow: none !important;
  }
`

const DISALLOWED = [
  'script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'picture', 'source', 'video', 'audio'
]

const VOID_HTML_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'
])

function livechatWaveIsVoidElement (el) {
  if (!isValidElement(el)) return false
  const t = el.type
  return typeof t === 'string' && VOID_HTML_TAGS.has(t)
}

function livechatWaveSkipElement (el) {
  if (!isValidElement(el)) return false
  const p = el.props
  if (p?.['data-livechat-no-wave'] != null) return true
  if (p?.['data-livechat-fenced'] != null) return true
  return false
}

function mapWaveChildren (children, startOffset) {
  if (children == null || children === false) return { nodes: [], nextOffset: startOffset }
  let offset = startOffset
  const out = []
  Children.forEach(children, (child, idx) => {
    if (child == null || child === false) return
    if (typeof child === 'number') {
      const s = String(child)
      ;[...s].forEach((ch, j) => {
        out.push(<RsWaveChar key={`${offset}-n-${j}`} $charIndex={offset}>{ch}</RsWaveChar>)
        offset += 1
      })
      return
    }
    if (typeof child === 'string') {
      ;[...child].forEach((ch, j) => {
        const display = ch === ' ' ? '\u00a0' : ch === '\n' ? '\u00a0' : ch
        out.push(<RsWaveChar key={`${offset}-s-${j}`} $charIndex={offset}>{display}</RsWaveChar>)
        offset += 1
      })
      return
    }
    if (!isValidElement(child)) {
      out.push(<Fragment key={`x-${idx}`}>{child}</Fragment>)
      return
    }
    if (livechatWaveIsVoidElement(child)) {
      out.push(cloneElement(child, { key: child.key ?? `void-${idx}` }))
      return
    }
    if (child.type === Fragment) {
      const inner = mapWaveChildren(child.props.children, offset)
      offset = inner.nextOffset
      out.push(<Fragment key={child.key ?? `fr-${idx}`}>{inner.nodes}</Fragment>)
      return
    }
    if (livechatWaveSkipElement(child)) {
      out.push(cloneElement(child, { key: child.key ?? `sk-${idx}` }))
      return
    }
    const inner = mapWaveChildren(child.props.children, offset)
    offset = inner.nextOffset
    out.push(cloneElement(child, { key: child.key ?? idx }, inner.nodes))
  })
  return { nodes: out, nextOffset: offset }
}

function WaveStringSplitter ({ children }) {
  const { nodes } = mapWaveChildren(children, 0)
  return <>{nodes}</>
}

WaveStringSplitter.propTypes = {
  children: PropTypes.node
}

export default function LivechatMessageRichBody ({ text = '', fencedCodeBacking, inlineFlow = false, rsTextEffectsEnabled = false }) {
  const theme = useContext(ThemeContext)
  const Backing = fencedCodeBacking

  const { markdownText, rsMotion, rsGlow, rsLiteralOnly } = useMemo(() => {
    if (!rsTextEffectsEnabled) {
      return { markdownText: text, rsMotion: null, rsGlow: null, rsLiteralOnly: false }
    }
    const parsed = parseLivechatRsPrefix(text)
    if (!parsed) return { markdownText: text, rsMotion: null, rsGlow: null, rsLiteralOnly: false }
    return {
      markdownText: parsed.body,
      rsMotion: parsed.motion,
      rsGlow: parsed.glow,
      rsLiteralOnly: true
    }
  }, [rsTextEffectsEnabled, text])

  const markdownForRemark = useMemo(
    () => (rsLiteralOnly ? '' : livechatEscapeFencedCodeUnlessLeading(markdownText)),
    [markdownText, rsLiteralOnly]
  )

  const copyCodeBlock = async (event, raw) => {
    event.stopPropagation()
    if (!navigator.clipboard?.writeText) {
      emitNotificationEvent('Error', 'Clipboard updating unavailable.', <CopySVG style={{ height: 22 }}/>, theme._p_red)
      return
    }

    try {
      await navigator.clipboard.writeText(raw)
      emitNotificationEvent('Copied', 'Code copied to clipboard.', <CopySVG style={{ height: 22 }}/>, theme._p_purple)
    } catch {
      emitNotificationEvent('Error', 'Clipboard updating unavailable.', <CopySVG style={{ height: 22 }}/>, theme._p_red)
    }
  }

  const components = useMemo(() => {
    const renderCode = ({ inline, className, children, node, ...rest }) => {
      const raw = Children.toArray(children).join('').replace(/\n$/, '')
      if (raw.trim() === '') return null
      const hasFenceLanguage = /language-[\w#.+-]+/i.test(className || '')
      const useFenceHighlighter = inline === false || hasFenceLanguage
      if (!useFenceHighlighter) {
        return <InlineCodeChip {...rest}>{raw}</InlineCodeChip>
      }
      const lang = prismLanguageFromClassName(className)
      const langLabel = codeFenceLabelFromClassName(className)
      const meta = codeFenceMetaFromNode(node)
      const highlighted = (
        <SyntaxHighlighter
          language={lang}
          style={LIVECHAT_CODE_PRISM_STYLE}
          PreTag="div"
          showLineNumbers={true}
          lineNumberStyle={{
            minWidth: '2.5em',
            paddingRight: '12px',
            color: theme.ashBay,
            opacity: 0.8,
            userSelect: 'none'
          }}
          customStyle={{
            margin: 0,
            padding: '10px 12px',
            borderRadius: 0,
            fontSize: '12px',
            background: 'transparent',
            overflow: 'visible',
            overflowX: 'visible',
            overflowY: 'visible'
          }}
          codeTagProps={{ style: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace', background: 'transparent' } }}
        >
          {raw}
        </SyntaxHighlighter>
      )
      const FencedCodeScrollRoot = getFencedCodeScrollRoot(Backing)
      return (
        <FencedCodeScrollRoot theme={theme}>
          <CodeBlockHeader theme={theme}>
            <CodeBlockMeta>
              <CodeLanguage theme={theme}>{langLabel}</CodeLanguage>
              {meta && <CodeMetaText theme={theme}>{meta}</CodeMetaText>}
            </CodeBlockMeta>
            <CodeCopyButton
              theme={theme}
              type='button'
              aria-label='Copy code block'
              title='Copy code'
              onClick={event => copyCodeBlock(event, raw)}
            >
              <CopySVG style={{ height: 13, width: 13, fill: theme.textino }}/>
            </CodeCopyButton>
          </CodeBlockHeader>
          <FencedCodeBodyXScroll>
            {highlighted}
          </FencedCodeBodyXScroll>
        </FencedCodeScrollRoot>
      )
    }

    if (rsMotion !== 'wave') {
      return {
        a: ({ children }) => <span>{children}</span>,
        img: () => null,
        h1: ({ children }) => <p>{children}</p>,
        h2: ({ children }) => <p>{children}</p>,
        h3: ({ children }) => <p>{children}</p>,
        h4: ({ children }) => <p>{children}</p>,
        h5: ({ children }) => <p>{children}</p>,
        h6: ({ children }) => <p>{children}</p>,
        pre: ({ children }) => <>{children}</>,
        code: renderCode
      }
    }

    return {
      a: ({ children }) => <span><WaveStringSplitter>{children}</WaveStringSplitter></span>,
      img: () => null,
      p: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      h1: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      h2: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      h3: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      h4: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      h5: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      h6: ({ children }) => <p><WaveStringSplitter>{children}</WaveStringSplitter></p>,
      li: ({ children }) => <li><WaveStringSplitter>{children}</WaveStringSplitter></li>,
      blockquote: ({ children }) => <blockquote><WaveStringSplitter>{children}</WaveStringSplitter></blockquote>,
      del: ({ children }) => <del><WaveStringSplitter>{children}</WaveStringSplitter></del>,
      pre: ({ children }) => <>{children}</>,
      code: renderCode
    }
  }, [theme, Backing, rsMotion])

  if (text === '' || text === undefined) return null

  const rsLiteralParagraph = rsMotion === 'wave'
    ? (
      <p>
        <WaveStringSplitter>{markdownText}</WaveStringSplitter>
      </p>
    )
    : <p>{markdownText}</p>

  const bodyEl = rsLiteralOnly
    ? rsLiteralParagraph
    : (
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkLivechatCodeFenceMeta]}
        disallowedElements={DISALLOWED}
        unwrapDisallowed
        urlTransform={() => ''}
        components={components}
      >
        {markdownForRemark}
      </ReactMarkdown>
    )

  return (
    <RichRoot theme={theme} $inlineFlow={inlineFlow}>
      {rsMotion || rsGlow
        ? (
          <RsEffectProse theme={theme} $motion={rsMotion} $glow={rsGlow} $inlineFlow={inlineFlow}>
            {bodyEl}
          </RsEffectProse>
        )
        : bodyEl}
    </RichRoot>
  )
}

LivechatMessageRichBody.propTypes = {
  text: PropTypes.string,
  fencedCodeBacking: PropTypes.elementType.isRequired,
  inlineFlow: PropTypes.bool,
  rsTextEffectsEnabled: PropTypes.bool
}
