// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// file: Field.jsx
import React, { useEffect, useLayoutEffect, useState, useContext, useRef } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import { Link } from 'react-router-dom'
import { MISC_COLORS } from '../../constants/themes.constants.js'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'
import ArrowLeftSVG from '../../assets/svgs/arrow-left.svg?react'

const FieldContainer = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  margin: 8px 0;
  z-index: 1;
  position: relative;
  ${props => props?.sx}
`
const TitleWrapper = styled.div`
  display: flex;
  text-align: left;
  font-size: 14px;
  color: #ffffff77;
  user-select: none;
  padding-bottom: 5px;
  & > div { margin-right: 5px; }
`
const FieldWrapper = styled.div`
  width: 100%;
  min-width: 0;
  max-width: 100%;
  min-height: 40px;
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  color: ${props => props.fontColor};
  background: ${props => props.backgroundColor};
  border: 1px solid;
  padding: ${props => (props.isTextAreaMode ? '7px 8px' : '0 8px')};
  margin: 0;
  flex-wrap: ${props => (props.isTextAreaMode ? 'wrap' : 'nowrap')};
  box-sizing: border-box;
  overflow: hidden;
  border-radius: ${props => props.borderRadius}px;
  & > input::-webkit-outer-spin-button,
  & > input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
  & > input[type=number] { -moz-appearance: textfield; appearance: textfield; }
`
const FootnoteWrapper = styled.div`
  display: flex;
  font-size: 12px;
  user-select: none;
  margin-top: 2px;
  & > div:nth-child(1) { opacity: 0.5; }
`
const LinkStyled = styled(Link)`
  color: ${MISC_COLORS.link.default};
  text-decoration: none;
  &:hover { color: ${MISC_COLORS.link.hover} }
`
const CharCountBox = styled.div`
  width: 30px;
  height: 30px;
  min-width: 30px;
  min-height: 30px;
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  box-sizing: border-box;
  border-radius: 6px;
  background-color: ${props => props.theme.textino + '1A'};
  font-size: 11px;
  font-weight: 500;
  color: ${props => (props.$isOverLimit ? props.theme._p_red : props.theme.textino)};
  font-variant-numeric: tabular-nums;
  user-select: none;
  line-height: 1;
`
const SendButton = styled.div`
  height: 30px;
  width: 30px;
  min-height: 30px;
  min-width: 30px;
  aspect-ratio: 1;
  display: flex;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  border-radius: 6px;
  background-color: ${props => props.theme.textino + '1A'};
  padding: 2px;
  box-sizing: border-box;
  -webkit-tap-highlight-color: transparent;
  flex-shrink: 0;

  @media (hover: hover) and (pointer: fine) {
    &:hover { background-color: ${props => props.theme.textino + '28'}; }
  }

  &:active { background-color: ${props => props.theme.textino + '14'}; }

  ${props => props.$disabled && `
    opacity: 0.38;
    cursor: not-allowed;
    background-color: ${props.theme.textino + '0D'};

    @media (hover: hover) and (pointer: fine) {
      &:hover { background-color: ${props.theme.textino + '0D'}; }
    }

    &:active { background-color: ${props.theme.textino + '0D'}; }
  `}
`
const Editor = styled.div`
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  max-width: 100%;
  padding: ${props => (props.isTextAreaMode ? '8px 0' : '0')};
  color: ${props => props.fontColor};
  font-size: ${props => props.fontSize}px;
  background: transparent;
  border: none;
  outline: none;
  white-space: ${props => (props.isTextAreaMode ? 'pre-wrap' : 'nowrap')};
  ${props => props.isTextAreaMode
    ? 'overflow: auto;'
    : 'overflow-x: auto; overflow-y: hidden; -webkit-overflow-scrolling: touch;'}
  word-break: break-word;
  position: relative;
  max-height: ${props => (props.$textAreaMaxHeightPx != null ? `${props.$textAreaMaxHeightPx}px` : 'none')};

  &:empty:before {
    content: attr(data-placeholder);
    color: ${props => props.fontColor};
    pointer-events: none;
    opacity: 0.5;
  }

  & span.mention { background-color: ${props => props.theme._s_blue}; color: ${props => props.theme._p_blue}; padding: 3px; border-radius: 6px; overflow: hidden; }
  & span.hashtag { background-color: ${props => props.theme._s_orange}; color: ${props => props.theme._p_orange}; padding: 3px; border-radius: 6px; }
  & span.ticker { background-color: ${props => props.theme._s_purple}; color: ${props => props.theme._p_purple}; padding: 3px; border-radius: 6px; text-transform: uppercase; }

  -webkit-user-select: text;
  -moz-user-select: text;
  -ms-user-select: text;
  user-select: text;

  &::selection,
  & *::selection {
    background-color: ${props => props.theme._p_blue + '66'};
    color: ${props => props.fontColor};
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    // Note: iOS Safari requires input font size to be 16px
    //       to prevent zooming when inputting text.
    //       This is not an issue on desktop browsers.
    font-size: 16px;
  }
`
const InputStyled = styled.input`
  flex: 1 1 0;
  width: 0;
  min-width: 0;
  max-width: 100%;
  padding: 4px 3px;
  color: ${props => props.fontColor};
  font-size: ${props => props.fontSize}px;
  background: transparent;
  border: none;
  outline: none;
  white-space: nowrap;
  overflow: hidden;
  word-break: break-word;
  border-radius: 2px;
  &::placeholder { color: ${props => props.fontColor}; opacity: 0.5; }

  -webkit-user-select: text;
  -moz-user-select: text;
  -ms-user-select: text;
  user-select: text;

  &::selection {
    background-color: ${props => props.theme._p_blue + '66'};
    color: ${props => props.fontColor};
  }

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    // Note: iOS Safari requires input font size to be 16px
    //       to prevent zooming when inputting text.
    //       This is not an issue on desktop browsers.
    font-size: 16px;
  }
`

export default function Field (props) {
  const theme = useContext(ThemeContext)
  const charCountBoxRef = useRef(null)
  
  // uncontrolled internal state (kept for back-compat)
  const [text, setText] = useState(props.initState || '')

  // controlled detection + single rendered value
  const isControlled = props.text !== undefined && typeof props.setText === 'function'
  const rendered = isControlled ? (props.text ?? '') : text

  const fieldRef = useRef(null)
  const isEditorMode = ['text', 'textArea'].includes(props.inputType)
  const effectiveTextAreaMode = props.inputType === 'textArea'

  // IME guard + local-edit flag (prevents external CE sync during local edits)
  const [composing, setComposing] = useState(false)
  const localEditRef = useRef(false)
  const lastAppliedExternal = useRef(null)

  const commit = next => {
    localEditRef.current = true
    if (isControlled) props.setText(next)
    else setText(next)
  }

  const playCharLimitWiggle = () => {
    const el = charCountBoxRef.current
    if (!el) return
    el.animate(
      [
        { transform: 'translate3d(0, 0, 0)' },
        { transform: 'translate3d(-5px, 0, 0)' },
        { transform: 'translate3d(5px, 0, 0)' },
        { transform: 'translate3d(-4px, 0, 0)' },
        { transform: 'translate3d(4px, 0, 0)' },
        { transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 420, easing: 'ease-in-out' }
    )
  }

  // init uncontrolled only
  useEffect(() => {
    if (!fieldRef.current || isControlled) return
    if (!isEditorMode) fieldRef.current.value = props.initState || ''
    else fieldRef.current.innerText = props.initState || ''
  }, [props.initState, props.inputType, isEditorMode, isControlled])

  // sync CE DOM only on *external* changes (don’t clobber spans/caret after local edits)
  useLayoutEffect(() => {
    if (!isEditorMode) return
    const el = fieldRef.current
    if (!el) return
    if (composing) return

    // if this render was triggered by a local edit, skip dom sync
    if (localEditRef.current) {
      localEditRef.current = false
      lastAppliedExternal.current = rendered
      return
    }

    // controlled external change: force DOM to match rendered (plain text)
    if (isControlled && rendered !== lastAppliedExternal.current) {
      const current = el.textContent ?? ''
      if (current !== rendered) {
        // this will clear token spans; if you want to preserve them on external sync,
        // you’d need to store/render HTML + sanitize instead.
        el.textContent = rendered
      }
      lastAppliedExternal.current = rendered

      // Only preserve the caret for a field the user is actively editing.
      const sel = document.activeElement === el ? window.getSelection() : null
      if (sel) {
        sel.removeAllRanges()
        const r = document.createRange()
        r.selectNodeContents(el)
        r.collapse(false)
        sel.addRange(r)
      }
    }
  }, [rendered, isEditorMode, composing, isControlled])

  // legacy mirror
  useEffect(() => { props.stateMirror?.(rendered) }, [rendered])

  // token extraction based on actual DOM
  useEffect(() => {
    if (!isEditorMode) {
      props?.onTokensExtracted?.({ mentions: [], tags: [], tickers: [] })
      return
    }
    const el = fieldRef.current
    if (!el) return
    const mentionEls = el.querySelectorAll('span.mention')
    const hashtagEls = el.querySelectorAll('span.hashtag')
    const tickerEls  = el.querySelectorAll('span.ticker')
    const mentions = Array.from(mentionEls, s => s.textContent.slice(1))
    const tags     = Array.from(hashtagEls, s => s.textContent.slice(1))
    const tickers  = Array.from(tickerEls,  s => s.textContent.slice(1))
    props?.onTokensExtracted?.({ mentions, tags, tickers })
  }, [rendered, isEditorMode])

  const handleInput = () => {
    if (!fieldRef.current || !isEditorMode) return
    const raw = fieldRef.current.innerText ?? ''
    const rawNorm = effectiveTextAreaMode
      ? raw.replace(/\u00A0/g, ' ')
      : raw.replace(/\n/g, '').replace(/\u00A0/g, ' ')
    let val = rawNorm
    if (!val.trim()) {
      fieldRef.current.innerHTML = ''
      val = ''
    } else if (val !== rawNorm) {
      fieldRef.current.innerText = val
    }
    commit(val)
  }

  const insertPlainTextAtCaret = (text) => {
    const el = fieldRef.current
    if (!el) return

    const sel = window.getSelection()
    if (!sel?.rangeCount) {
      // fallback: append
      el.appendChild(document.createTextNode(text))
      return
    }
    const range = sel.getRangeAt(0)
    range.deleteContents()

    const node = document.createTextNode(text)
    range.insertNode(node)

    // move caret after inserted node
    range.setStartAfter(node)
    range.collapse(true)
    sel.removeAllRanges()
    sel.addRange(range)
  }

  const handleEditorPaste = e => {
    if (!isEditorMode) return
    const text = e?.clipboardData?.getData('text/plain')
    if (typeof text !== 'string') return
    e.preventDefault()

    const normalized = effectiveTextAreaMode
      ? text.replace(/\u00A0/g, ' ')
      : text.replace(/[\r\n]+/g, ' ').replace(/\u00A0/g, ' ')

    insertPlainTextAtCaret(normalized)
    handleInput()
  }

  const handleEditorDrop = e => {
    if (!isEditorMode) return
    const text = e?.dataTransfer?.getData('text/plain')
    if (typeof text !== 'string' || text.length === 0) return
    e.preventDefault()

    const normalized = effectiveTextAreaMode
      ? text.replace(/\u00A0/g, ' ')
      : text.replace(/[\r\n]+/g, ' ').replace(/\u00A0/g, ' ')

    insertPlainTextAtCaret(normalized)
    handleInput()
  }

  const handleInputPaste = e => {
    if (isEditorMode) return
    const text = e?.clipboardData?.getData('text/plain')
    if (typeof text !== 'string') return
    const el = fieldRef.current
    if (!el) return
    e.preventDefault()

    const start = typeof el.selectionStart === 'number' ? el.selectionStart : (el.value || '').length
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : (el.value || '').length
    const next = (el.value || '').slice(0, start) + text + (el.value || '').slice(end)
    commit(next)

    // restore caret after React updates value
    requestAnimationFrame(() => {
      try { el.setSelectionRange(start + text.length, start + text.length) } catch {}
    })
  }

  const isMobileReturnKeyEvent = () => (
    effectiveTextAreaMode &&
    props.mobileReturnKey &&
    typeof window !== 'undefined' &&
    window.matchMedia?.(MOBILE_VIEWPORT_MEDIA_QUERY)?.matches
  )

  const handleTagProcessing = e => {
    if (!props?.toggledTags?.length) return
    const isSpace = e.key === ' '
    const isEnter = e.key === 'Enter'
    if (!isSpace && !isEnter) return

    const sel = window.getSelection()
    if (!sel?.rangeCount) return
    const range = sel.getRangeAt(0)
    if (!range.collapsed) return

    const node = range.startContainer
    if (node.nodeType !== Node.TEXT_NODE) return // safety: only tokenize in text nodes

    const offset = range.startOffset
    const before = (node.textContent || '').slice(0, offset)

    const patterns = []
    props?.toggledTags?.includes('mention') && patterns.push({ regex: /(?:^|\s)@(\w+)$/,  cls: 'mention', sym: '@' })
    props?.toggledTags?.includes('hashtag') && patterns.push({ regex: /(?:^|\s)#(\w+)$/,  cls: 'hashtag', sym: '#' })
    props?.toggledTags?.includes('ticker')  && patterns.push({ regex: /(?:^|\s)\$(\w+)$/, cls: 'ticker',  sym: '$' })

    for (let { regex, cls, sym } of patterns) {
      const m = regex.exec(before)
      if (!m) continue

      e.preventDefault() // avoid newline/space from the CE default

      let tok = cls === 'ticker' ? m[1].toUpperCase() : m[1]
      const start = before.lastIndexOf(sym + m[1])
      range.setStart(node, start)
      range.setEnd(node, offset)
      range.deleteContents()

      const span = document.createElement('span')
      span.className = cls
      span.contentEditable = 'false'
      span.textContent = sym + tok
      range.insertNode(span)

      // space => nbsp; enter => newline in textarea mode, else nbsp so single-line fields can chain @mentions (@a[Enter]@b)
      const sep = isSpace ? '\u00A0' : (effectiveTextAreaMode ? '\n' : '\u00A0')
      span.insertAdjacentText('afterend', sep)

      // caret after inserted token/separator
      sel.removeAllRanges()
      const nr = document.createRange()
      if (sep) {
        nr.setStart(span.nextSibling, sep.length)
      } else {
        nr.setStartAfter(span)
      }
      nr.collapse(true)
      sel.addRange(nr)

      handleInput() // update state
      break
    }
  }

  const handleSubmission = e => {
    if (!props?.enterKeySubmit || e.key !== 'Enter') return
    if (e.isComposing || e.nativeEvent?.isComposing) return
    // textarea mode: Shift+Enter keeps default (newline); plain Enter submits
    if (effectiveTextAreaMode && e.shiftKey) return
    if (isMobileReturnKeyEvent()) return

    if (props.maxCharCount > 0 && rendered.length > props.maxCharCount) {
      e.preventDefault()
      playCharLimitWiggle()
      return
    }

    e.preventDefault()

    props.onSubmit?.(rendered)
    if (props?.clearOnSubmit) {
      commit('')
      if (fieldRef.current) {
        if (isEditorMode) fieldRef.current.innerHTML = ''
        else fieldRef.current.value = ''
      }
    }
  }

  const handleMultiline = e => {
    if (e.key === 'Enter' && !effectiveTextAreaMode) e.preventDefault()
  }

  const handleFocus = () => {
    if (!props.scrollIntoViewOnFocus) return
    setTimeout(() => {
      fieldRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    }, 120)
  }

  const isValid = props?.regexCheck ? props?.regexCheck?.test(rendered) : true
  useEffect(() => { props?.isRegexMatched?.(isValid) }, [isValid])

  const hasSendableText = rendered.trim().length > 0
  const showSendButton = props.submitToggle && hasSendableText
  const isOverCharLimit = props.maxCharCount > 0 && rendered.length > props.maxCharCount

  const textAreaEditorMaxHeightPx = effectiveTextAreaMode
    ? (Number.isFinite(props.textAreaMaxHeightPx) && props.textAreaMaxHeightPx > 0
      ? props.textAreaMaxHeightPx
      : 300)
    : undefined

  return (
    <FieldContainer sx={props?.sx}>
      {props.title && (
        <TitleWrapper>
          <div>{props.title}</div>
          {props.required && <div style={{ color: MISC_COLORS.requirementRed }}>*</div>}
        </TitleWrapper>
      )}

      <FieldWrapper
        backgroundColor={theme.deepSpaceBay}
        fontSize={props.fontSize || 14}
        borderRadius={props.borderRadius ?? 5}
        isActive={rendered.length > 0}
        isTextAreaMode={effectiveTextAreaMode}
        style={{ borderColor: isValid ? theme.ashBay : MISC_COLORS.requirementRed, margin: 0 }}
      >
        {isEditorMode ? (
          <Editor
            theme={theme}
            ref={fieldRef}
            contentEditable
            suppressContentEditableWarning
            isTextAreaMode={effectiveTextAreaMode}
            fontColor={theme.textino}
            fontSize={props.fontSize || 14}
            data-placeholder={props.initText}
            role='textbox'
            aria-multiline={effectiveTextAreaMode}
            inputMode={props.inputMode}
            enterKeyHint={props.enterKeyHint}
            autoCapitalize={props.autoCapitalize}
            autoCorrect={props.autoCorrect}
            spellCheck={props.spellCheck}
            onInput={handleInput}
            onKeyDown={e => { handleMultiline(e); handleTagProcessing(e); handleSubmission(e) }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onPaste={handleEditorPaste}
            onDrop={handleEditorDrop}
            onFocus={handleFocus}
            $textAreaMaxHeightPx={textAreaEditorMaxHeightPx}
          />
        ) : (
          <InputStyled
            ref={fieldRef}
            type={props.inputType}
            value={rendered}
            onChange={e => commit(e.target.value)}
            fontColor={theme.textino}
            fontSize={props.fontSize || 14}
            placeholder={props.initText}
            onKeyDown={handleSubmission}
            onPaste={handleInputPaste}
            name={props.name}
            autoComplete={props.autoComplete}
            autoCapitalize={props.autoCapitalize}
            autoCorrect={props.autoCorrect}
            spellCheck={props.spellCheck}
            onFocus={handleFocus}
          />
        )}

        {props.displayCharCount && (
          <CharCountBox ref={charCountBoxRef} aria-hidden="true" $isOverLimit={isOverCharLimit}>
            {props.maxCharCount - rendered.length}
          </CharCountBox>
        )}

        {showSendButton && (
          <SendButton
            $disabled={isOverCharLimit}
            role="button"
            tabIndex={isOverCharLimit ? -1 : 0}
            aria-disabled={isOverCharLimit}
            onClick={() => {
              if (isOverCharLimit) {
                playCharLimitWiggle()
                return
              }
              props.onSubmit?.(rendered)
              if (props?.clearOnSubmit) {
                commit('')
                if (fieldRef.current) {
                  if (isEditorMode) fieldRef.current.innerHTML = ''
                  else fieldRef.current.value = ''
                }
              }
            }}
          >
            <ArrowLeftSVG style={{ height: 12, width: 12, fill: theme.textino, transform: 'rotate(90deg)' }}/>
          </SendButton>
        )}
      </FieldWrapper>

      {props.footnote && (
        <FootnoteWrapper>
          {props.footnoteLink ? <LinkStyled to={props.footnoteLink}>{props.footnote}</LinkStyled> : <div>{props.footnote}</div>}
        </FootnoteWrapper>
      )}
    </FieldContainer>
  )
}

Field.propTypes = {
  title: PropTypes.string,
  required: PropTypes.bool,
  initState: PropTypes.string,
  initText: PropTypes.string,
  stateMirror: PropTypes.func,
  onTokensExtracted: PropTypes.func,
  onSubmit: PropTypes.func,
  isRegexMatched: PropTypes.func,
  toggledTags: PropTypes.arrayOf(PropTypes.oneOf(['mention','hashtag','ticker'])),
  enterKeySubmit: PropTypes.bool,
  regexCheck: PropTypes.instanceOf(RegExp),
  borderRadius: PropTypes.number,
  fontSize: PropTypes.number,
  submitToggle: PropTypes.bool,
  displayCharCount: PropTypes.bool,
  maxCharCount: PropTypes.number,
  footnote: PropTypes.string,
  footnoteLink: PropTypes.string,
  sx: PropTypes.object,
  inputType: PropTypes.oneOf(['text','textArea','email','password']),
  inputMode: PropTypes.string,
  enterKeyHint: PropTypes.string,
  mobileReturnKey: PropTypes.bool,
  scrollIntoViewOnFocus: PropTypes.bool,
  /** When `inputType` is textArea, max height of the contentEditable (px); defaults to 300. Pass a positive number to override. */
  textAreaMaxHeightPx: PropTypes.number,
  clearOnSubmit: PropTypes.bool,

  // controlled mode
  text: PropTypes.string,
  setText: PropTypes.func,

  // input attrs (for autofill / password managers)
  name: PropTypes.string,
  autoComplete: PropTypes.string,
  autoCapitalize: PropTypes.string,
  autoCorrect: PropTypes.string,
  spellCheck: PropTypes.oneOfType([PropTypes.bool, PropTypes.string])
}

Field.defaultProps = {
  initState: '',
  initText: 'Type a message...',
  stateMirror: () => {},
  onTokensExtracted: () => {},
  onSubmit: () => {},
  isRegexMatched: () => {},
  toggledTags: [],
  enterKeySubmit: false,
  regexCheck: null,
  borderRadius: 8,
  fontSize: 14,
  submitToggle: false,
  displayCharCount: false,
  maxCharCount: 0,
  footnote: '',
  footnoteLink: '',
  required: false,
  sx: {},
  inputType: 'text',
  inputMode: undefined,
  enterKeyHint: undefined,
  mobileReturnKey: false,
  scrollIntoViewOnFocus: false,
  clearOnSubmit: true,

  name: undefined,
  autoComplete: undefined,
  autoCapitalize: 'off',
  autoCorrect: 'off',
  spellCheck: false
}