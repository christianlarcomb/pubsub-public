// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// library imports
import React, { useContext, useRef, useEffect, useState, useMemo } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useNavigate } from 'react-router-dom'
import { useNavigator } from './navigator.view.jsx'
import { humanReadableIdConvert } from '../../scripts/global.js'
import { emitter, emitModalPushEvent, emitNotificationEvent } from '../../components/event-components/index.jsx'
import { Portal } from 'react-portal'
import useUserReduxState from '../../state_management/hooks/useUserReduxState.js'
import Long from 'long'
import { SESSION_SOCKET } from '../../state_management/managers/SocketStateManager.js'

// component imports
import Card from '../../components/core-components/card.component.jsx'
import ProfileCard from '../../components/core-components/profile-card.component.jsx'
import ControlPanelModal from '../../modals/control-panel/index.jsx'
import CardUnlockModal from '../../modals/purchase/card_unlock.modal.jsx'
import Button from '../../components/core-components/button.component.jsx'
import CardCreateModal from '../../modals/card_create.modal.jsx'

/* Core-Components */
import Field from '../../components/core-components/field.component.jsx'
import UserBox from '../../components/core-components/user_box.component.jsx'

/* Cards Navbar */
import AppLogoEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'
import AddSVG from '../../assets/svgs/plus.svg?react'
import SearchSVG from '../../assets/svgs/search.svg?react'
import RefreshSVG from '../../assets/svgs/refresh.svg?react'
// icons
import ArrowLeftSVG from '../../assets/svgs/angle-left.svg?react'
import CursorTrackInfoGlow from '../../components/core-components/cursor-tracked-info-glow.component.jsx'
import usePreferencesReduxState from '../../state_management/hooks/usePreferencesReduxState.js'
import ErrorNotifySVG from '../../assets/svgs/error.notify.svg?react'

import { DemoCards } from '../../misc/demo_data/data.js'

const PreviewViewport = styled.div`
  height: 100%;
  width: auto;
  display: flex;
  &:hover { cursor: ns-resize; }
`

const PreviewNavigation = styled.div`
  height: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  margin-right: 5px;
`

const PreviewSlider = styled.div`
  height: 100%;
  width: auto;
  min-width: 30px;
  flex: 0 0 auto;
  overflow: scroll;
  overflow-x: hidden;
  background-color: ${props => props.theme.liteSpaceBay};
  // Styling individual rows
  & > div {
    display: flex;
    gap: 4px;
  }

  &::-webkit-scrollbar {
    width: 0;
  }
`

const CardsContainer = styled.div`
  display: flex;
  height: 100%;
  width: 100%;
`

const DataRenderWrapper = styled.div`
  height: 100%;
  width: 100%;

  display: flex;
  justify-content: center;
  align-items: center;
`

const NavBarContainer = styled.div`
  display: flex;
  height:  100%;
  width:   calc(100% - 20px);
  justify-content: space-between;
  align-items: center;
  padding: 0 10px 0 10px;

  -webkit-user-select: none; /* chrome/safari */
  -moz-user-select: none;    /* firefox */
  -ms-user-select: none;     /* ie/edge */
  user-select: none;         /* modern browsers */

  section {
    display: flex;
    
    div {
      margin: 0 8px;
    }
  }
`

const ContentUnavailableSection = styled.div`
  position: absolute;
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  color: gray;
  flex-wrap: wrap;
  flex-direction: column;

  user-select: none; /* standard */
  -webkit-user-select: none; /* safari */
  -moz-user-select: none; /* firefox */
  -ms-user-select: none; /* ie/edge */

  & > div:nth-child(1) {
    color: white;
    font-size: 24px;
    opacity: 0.5;
  }

  & > div:nth-child(2) {
    color: white;
    font-size: 18px;
    opacity: 0.3;
  }
`

const WID_BASE = 420
const DELTA_REQ = 390
const SUGGEST_DEBOUNCE_MS = 180
const EMPTY_FEED_RETRY_ACTIVE_VISIBLE_MS = 100
const EMPTY_FEED_RETRY_ACTIVE_HIDDEN_MS = 1000
const EMPTY_FEED_RETRY_IDLE_VISIBLE_MS = 3000
const EMPTY_FEED_RETRY_IDLE_HIDDEN_MS = 10000
const CARD_EXPIRY_SWEEP_MIN_MS = 1000
const CARD_EXPIRY_SWEEP_MAX_MS = 30000

export default
function CardsView ()
{
  const theme = useContext(ThemeContext)
  const navigate = useNavigate()
  const {
    users, cards, // queries users/cards
    cursor,
    setCards, setUsers, setCardOpenedData, // setters
    setCursor
  } = useNavigator()

  const { preferencesState } = usePreferencesReduxState()
  const isPreferencesReady = Boolean(preferencesState?.isSet)

  // useState calls 
  const [cardViewNumber, setCardViewNumber] = useState(Math.ceil(((window.innerWidth - WID_BASE) / DELTA_REQ)))
  const [page, setPage] = useState(0)
  
  // search-specific state
  const [search, setSearch] = useState('')
  const [activeQuery, setActiveQuery] = useState('')
  const [searchSubmitted, setSearchSubmitted] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [_error, setError] = useState(null)
  const [isSearchSuggestFocused, setIsSearchSuggestFocused] = useState(false)
  const loadingRef = useRef(loading)
  const activeQueryRef = useRef(activeQuery)
  const hasMoreRef = useRef(hasMore)
  useEffect(() => { loadingRef.current = loading }, [loading])
  useEffect(() => { activeQueryRef.current = activeQuery }, [activeQuery])
  useEffect(() => { hasMoreRef.current = hasMore }, [hasMore])
  
  // suggestion-specific state
  const [suggestions, setSuggestions] = useState([])
  const [_suggestLoading, setSuggestLoading] = useState(false)
  const [_suggestError, setSuggestError] = useState(null)

  const isSuggestionAvail = suggestions?.length > 0
  const isSearchNotSubmitted = !searchSubmitted
  const isFieldsFocused = isSearchSuggestFocused
  const showSuggestions = isSuggestionAvail && isSearchNotSubmitted && isFieldsFocused
  const isRenderAvail = users.length > 0 || cards.length > 0

  // References
  const cardsCountRef = useRef(0)
  const cardViewNumberRef = useRef(cardViewNumber)
  useEffect(() => { cardsCountRef.current = cards?.length }, [cards])
  useEffect(() => { cardViewNumberRef.current = cardViewNumber }, [cardViewNumber])

  // User state
  const { userState } = useUserReduxState()

  // calculations
  const cardAmountViewable = cards?.length - (cardViewNumber * page)
  const isAmountAvailableLessThanViewportNum = cardAmountViewable < cardViewNumber
  const viewableArraySize = isAmountAvailableLessThanViewportNum ? cardAmountViewable : cardViewNumber

  const previewViewportRef = useRef(null)
  const currentSetRef = useRef(null)
  const didNotifySessionFailureRef = useRef(false)

  const notifySessionFailure = () => {
    if (didNotifySessionFailureRef.current) return
    didNotifySessionFailureRef.current = true
    emitNotificationEvent(
      'Error',
      `We're having an issue establishing a connection to our services. Please try again later.`,
      <ErrorNotifySVG/>,
      theme._p_red
    )
  }

  // refs to current users/cards sets
  const cardsRef = useRef([])
  const usersRef = useRef([])
  useEffect(() => { cardsRef.current = cards }, [cards])
  useEffect(() => { usersRef.current = users }, [users])

  // make sure
  const prefsRef = useRef({})
  useEffect(() => { prefsRef.current = preferencesState }, [preferencesState])

  // Triggered on:
  // - Scroll condition
  // - Button condition
  // - Periodically on empty Card set
  // - Inquiry-State (search) Update - Below useEffect hook
  // --- function ---
  const handleCardsDataFetch = ({ appendMode = true, search = '' } = {}) => {
    if (process.env.REACT_APP_DATA_MODE !== 'LIVE') {
      setCards(prev => [...prev, ...DemoCards])
      return
    }
    if (loadingRef.current) return
    if (!hasMoreRef.current && appendMode) return

    // prevents calling data fetch until preferences are ready
    if (!prefsRef?.current?.isSet) { return }

    if (!SESSION_SOCKET?.socket?.connected) {
      notifySessionFailure()
      return
    }

    loadingRef.current = true
    setLoading(true)
    setError(null)

    const REQ_DAT = {
      inquiry: String(search || ''),
      cursor: appendMode ? cursor : null, // null = restart
      preferences: {
        // general app pref
        language: prefsRef?.current?.AppConfig_Language, // e.g. 'en', 'es', 'fr'

        // search weights
        bias: prefsRef?.current?.AppConfig_Search_Bias, // 'balanced' | 'fresh' | 'exploratory'

        // hard filters
        type:   prefsRef?.current?.AppConfig_Search_Type,   // 'all' | 'chat' | 'stream'
        nsfw:   prefsRef?.current?.AppConfig_Search_NSFW,   // 'none' | 'mixed' | 'all'
        access: prefsRef?.current?.AppConfig_Search_Access, // 'all' | 'available'
        ppv:    prefsRef?.current?.AppConfig_Search_PPV     // 'none' | 'mixed' | 'all'
      }
    }

    SESSION_SOCKET?.emit('fetch#cards', REQ_DAT, (res) => {
      const {
        success = false,
        results: {
          users: resUsers = [],
          cards: resCards = []
        } = {},
        cursor: nextCursor = null,
        hasMore: more = false,
        message,
        detail
      } = res || {}

      if (!success) {
        emitNotificationEvent('Error', message || detail || 'We could not load content. Please try again.', '', theme._p_red)
        setError(true)
        setLoading(false)
        loadingRef.current = false
        return
      }

      // profile header/sidebar
      setUsers(resUsers)

      // incoming cards only (dedupe rules differ for append vs replace)
      const incoming = Array.isArray(resCards) ? resCards : []

      // normalize expiration epoch (unchanged)
      for (let i = 0; i < incoming.length; i++) {
        let normalizedEpoch = incoming[i]?.meta?.expirationEpoch
        if (normalizedEpoch?.low != null) {
          normalizedEpoch = new Long(
            normalizedEpoch.low,
            normalizedEpoch.high,
            normalizedEpoch.unsigned
          ).toNumber()
          if (incoming[i]?.meta) incoming[i].meta.expirationEpoch = normalizedEpoch
        }
      }

      // Feed/scroll: avoid duplicates. Search/replace: show what was returned.
      // Note: This is a workaround to avoid duplicates in the feed/scroll due to search-engine logic.
      setCards(prev => {
        if (!appendMode) return incoming
        const seen = new Set(prev.map(c => humanReadableIdConvert(c?._id)))
        const add = incoming.filter(c => !seen.has(humanReadableIdConvert(c?._id)))
        return [...prev, ...add]
      })

      setCursor(nextCursor)
      setHasMore(Boolean(more))
      setLoading(false)
      loadingRef.current = false
    })
  }
  const handleCardsDataFetchRef = useRef(handleCardsDataFetch)
  handleCardsDataFetchRef.current = handleCardsDataFetch

  const handleFeedRefresh = () => {
    setSearch('')
    setActiveQuery('')
    setSearchSubmitted(false)
    setSuggestions([])
    setSuggestError(null)
    setSuggestLoading(false)
    setPage(0)
    setCursor(null)
    setHasMore(true)
    hasMoreRef.current = true
    handleCardsDataFetchRef.current?.({ appendMode: false, search: '' })
  }

  // Provide suggestions on 'search' update
  const suggestTimerRef = useRef(null)
  useEffect(() => {
    // empty → clear suggestions
    if (!search?.trim()) {
      setSuggestions([])
      setSuggestError(null)
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
      return
    }

    if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)

    suggestTimerRef.current = setTimeout(() => {
      setSuggestLoading(true)
      setSuggestError(null)

      SESSION_SOCKET?.emit('fetch#suggestions', { prefix: search }, (res) => {
        const { success = false, suggestions = [], message, detail } = res || {}
        if (!success) {
          setSuggestError(message || detail || 'suggest_failed')
          setSuggestions([])
        } else {
          setSuggestions(Array.isArray(suggestions) ? suggestions : [])
        }
        setSuggestLoading(false)
      })
    }, SUGGEST_DEBOUNCE_MS)

    return () => {
      if (suggestTimerRef.current) clearTimeout(suggestTimerRef.current)
    }
  }, [search])

  // Preventing no cards being displayed - always check periodically
  useEffect(() => {
    let retryTimeout = null

    const scheduleRetry = () => {
      const isCardDataUnavail = cardsRef?.current?.length === 0
      const isSearchEmpty = String(activeQueryRef?.current || '').trim() === ''
      const shouldUseFastRetry = isCardDataUnavail && isSearchEmpty
      const retryMs = document.visibilityState === 'visible'
        ? (shouldUseFastRetry ? EMPTY_FEED_RETRY_ACTIVE_VISIBLE_MS : EMPTY_FEED_RETRY_IDLE_VISIBLE_MS)
        : (shouldUseFastRetry ? EMPTY_FEED_RETRY_ACTIVE_HIDDEN_MS : EMPTY_FEED_RETRY_IDLE_HIDDEN_MS)
      retryTimeout = setTimeout(runRetryCheck, retryMs)
    }

    const runRetryCheck = () => {
      const isCardDataUnavail = cardsRef?.current?.length === 0
      const isSearchEmpty = String(activeQueryRef?.current || '').trim() === ''
      if (isCardDataUnavail && isSearchEmpty) {
        handleCardsDataFetch({ appendMode: false, search: '' })
      }
      scheduleRetry()
    }

    const handleVisibilityChange = () => {
      if (retryTimeout) clearTimeout(retryTimeout)
      scheduleRetry()
    }

    scheduleRetry()
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      if (retryTimeout) clearTimeout(retryTimeout)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  // Purge Expired Cards
  useEffect(() => {
    let sweepTimeout = null

    const scheduleSweep = () => {
      const cards = cardsRef?.current || []
      const currentDateEpoch = Date.now() - process.env.REACT_APP_META_EPOCH
      let nearestExpirationDelta = CARD_EXPIRY_SWEEP_MAX_MS

      for (const card of cards) {
        const expirationEpoch = Number(card?.meta?.expirationEpoch)
        if (!Number.isFinite(expirationEpoch) || expirationEpoch === -1) continue
        const delta = expirationEpoch - currentDateEpoch
        if (delta > 0) {
          nearestExpirationDelta = Math.min(nearestExpirationDelta, delta)
        }
      }

      const delay = Math.max(
        CARD_EXPIRY_SWEEP_MIN_MS,
        Math.min(CARD_EXPIRY_SWEEP_MAX_MS, nearestExpirationDelta)
      )

      sweepTimeout = setTimeout(runSweep, delay)
    }

    const runSweep = () => {
      const currentCards = cardsRef?.current || []
      const currentDateEpoch = Date.now() - process.env.REACT_APP_META_EPOCH
      const validCards = currentCards.filter(card => {
        const expirationEpoch = Number(card?.meta?.expirationEpoch)
        if (!Number.isFinite(expirationEpoch) || expirationEpoch === -1) return true
        return currentDateEpoch <= expirationEpoch
      })

      if (validCards.length !== currentCards.length) {
        setCards(validCards)
      }

      scheduleSweep()
    }

    scheduleSweep()

    return () => {
      if (sweepTimeout) clearTimeout(sweepTimeout)
    }
  }, [])

  // Bootstrap initial cards fetch once preferences are ready.
  useEffect(() => {
    if (process.env.REACT_APP_DATA_MODE === 'MOCK') {
      setCards(DemoCards)
      return
    }

    if (process.env.REACT_APP_DATA_MODE !== 'LIVE' || !isPreferencesReady) {
      return
    }

    let cancelled = false

    const bootstrap = async () => {
      const isConnected = SESSION_SOCKET?.socket?.connected || await SESSION_SOCKET?.connect()
      if (cancelled) return

      if (!isConnected) {
        notifySessionFailure()
        return
      }

      handleCardsDataFetch({ appendMode: false, search: activeQueryRef.current || '' })
    }

    bootstrap()

    return () => {
      cancelled = true
    }
  }, [isPreferencesReady])

  const normalizeDeltaY = (event) => {
    return event.deltaY * (event.deltaMode === 1 ? 40 : 1)
  }

  useEffect(() => {
    if (!isRenderAvail) return

    const container = previewViewportRef.current
    if (!container) return

    const handleWheel = (event) => {
      event.preventDefault()
      event.stopPropagation()

      const cardsPerPage = Math.max(cardViewNumberRef.current || 1, 1)
      const determinedMaxRow = Math.max(0, Math.floor((cardsCountRef.current - 1) / cardsPerPage))
      const isScrollingDown = normalizeDeltaY(event) > 0

      setPage(prevPage => {
        const goingToOrBeyondLastPage = (prevPage + 1) >= determinedMaxRow
        if (isScrollingDown && goingToOrBeyondLastPage) {
          handleCardsDataFetchRef.current?.({ appendMode: true, search: activeQueryRef.current || '' })
        }

        if (isScrollingDown) {
          return prevPage < determinedMaxRow ? prevPage + 1 : prevPage
        }

        return prevPage > 0 ? prevPage - 1 : prevPage
      })
    }

    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [isRenderAvail])

  // Ensure current set is always in view
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      currentSetRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest'
      })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [page, cards?.length, cardViewNumber])

  // Windows Resize Handling | Determine total viewable cards
  useEffect(() => {
    const handleResize = () => {
      // Determine Card Amount to Render
      const CURR_WIDTH = window.innerWidth
      const cardsToShow = Math.ceil(((CURR_WIDTH - WID_BASE) / DELTA_REQ))
      setCardViewNumber(cardsToShow)

      // Handle edge-case; out of bounds on resize
      if (currentSetRef.current === null && cardsCountRef.current > 0) {
        return setPage(prevPage => prevPage - 1)
      }
    }

    window.addEventListener('resize', handleResize)
    return () => { window.removeEventListener('resize', handleResize) }
  }, [])

  // helpers
  const handleUpButtonPress = () => {
    return setPage(prevPage => prevPage > 0 ? prevPage - 1 : prevPage)
  }
  const handleDownButtonPress = () => {
    return setPage(prevPage => {
      const cardsPerPage = Math.max(cardViewNumberRef.current || 1, 1)
      const determinedMaxRow = Math.max(0, Math.floor((cardsCountRef.current - 1) / cardsPerPage))
      const goingToOrBeyondLastPage = prevPage + 1 >= determinedMaxRow

      // If going onto last page - pull additional data
      if (goingToOrBeyondLastPage) { handleCardsDataFetch({ appendMode: true, search: activeQueryRef.current || '' }) }

      return prevPage < determinedMaxRow ? prevPage + 1 : prevPage
    })
  }

  const renderedUsers = useMemo(() => {
    return users?.map(userDoc => (
      <ProfileCard
        key={`profile-key=${humanReadableIdConvert(userDoc?._id)}`}
        toggleContextMenu={true}
        uuid={userDoc?._id}
        username={userDoc?.identifier?.username.content}
        primaryImagePath={userDoc?.media?.avatar?.cdnPath}
        secondaryImagePath={userDoc?.media?.banner?.cdnPath}
        nameColor={userDoc?.media?.colors?.nameColorHex}
        primaryColor={userDoc?.media?.colors?.primaryColorHex}
        secondaryColor={userDoc?.media?.colors?.secondaryColorHex}
        accessLevel={userDoc?.status?.access?.level}
        permissionsLevel={userDoc?.status?.permissions?.level}
        sx={{
          height: 200,
          width: 200
        }}
      />
    )) || []
  }, [users])

  const renderedCards = useMemo(() => {
    const viewArray = []
    for (let i = 0; i < viewableArraySize; i++) {
      const cardIndex = i + (page * cardViewNumber)
      const card = cards?.[cardIndex]
      if (!card) break

      viewArray.push(
        <Card
          key={`card-key=${cardIndex}`}
          data={card}
          isOpen={false}
          onOpen={() => {
            const trxRef = userState?.transactions?.find(trx => humanReadableIdConvert(trx?.content?.ids?.card) === humanReadableIdConvert(card?._id))

            // check if self is op - join is avail always
            const isOP = humanReadableIdConvert(card.meta.poster.uuid) === humanReadableIdConvert(userState?.uuid)

            // does user have proper access level?
            const userAccessLevel = userState?.accessLevel
            const cardAccessLevel = card?.preferences?.content?.accessLevel
            const hasValidAccessLevel = userAccessLevel >= cardAccessLevel

            // is ppv card? does user have the balance to unlock it?
            const { enabled: ppvEnabled=false, cost: ppvCost=150 } = card?.preferences?.content?.monetization?.payPerView
            const hasEnoughBalance = userState?.orbs >= ppvCost
            const goodUnlockStatus = trxRef?.pubsub?.status === 'completed'

            // invalid access-level -> send to order page
            if (!isOP && !hasValidAccessLevel)
            {
              emitModalPushEvent(<ControlPanelModal panel='shop' tab='access'/>)
              return
            }

            // no order found for ppv - either order modal or send to order page to increase balance
            if (!isOP && (ppvEnabled && !goodUnlockStatus))
            {
              // has the proper balance - open modal to unlock the content by completing transaction
              if (hasEnoughBalance) {
                emitModalPushEvent(
                  <CardUnlockModal
                    card={card}
                    cost={ppvCost}
                  />
                )
                return

              // does not have enough balance - send to get more orbs
              } else {
                emitModalPushEvent(<ControlPanelModal panel='shop' tab='orbs'/>)
                return
              }
            }

            // if nothing else caught - it's implied the user has valid access
            setCardOpenedData(card)
            navigate(`card/${humanReadableIdConvert(card?._id)}`)
          }}
        />
      )
    }
    return viewArray
  }, [cards, page, cardViewNumber, viewableArraySize, userState, navigate, setCardOpenedData])

  const renderedPreviewRows = useMemo(() => {
    const filteredCards = cards || []
    const safeCardViewNumber = cardViewNumber > 0 ? cardViewNumber : 1
    const totalPages = Math.ceil(filteredCards?.length / safeCardViewNumber)

    return [...Array(totalPages).keys()]?.map(r => {
      const remainingCards = filteredCards?.length - r * safeCardViewNumber
      const cardsInRow = Math.max(0, Math.min(safeCardViewNumber, remainingCards))

      return (
        <div
          ref={page === r ? currentSetRef : null}
          key={`card-preview-row=${r}`}
          style={{
            backgroundColor: page === r ? theme.ashBay : undefined,
            padding: '5px'
          }}
          onClick={() => setPage(r)}
        >
          {[...Array(cardsInRow).keys()]?.map(c => {
            const cardIndex = r * safeCardViewNumber + c
            const card = filteredCards[cardIndex]
            return (
              <div
                key={`card-preview-key=${cardIndex}`}
                style={{
                  width: 15,
                  height: 15,
                  borderStyle: 'solid',
                  borderWidth: 2,
                  borderColor: card?.content?.media?.colors?.primaryColorHex || 'transparent',
                  opacity: 0.5
                }}
              />
            )
          })}
        </div>
      )
    })
  }, [cards, cardViewNumber, page, theme.ashBay])

  const handleSearchSubmit = (text) => {
    setActiveQuery(text)
    // clear previous
    setCursor(null)
    setHasMore(true)
    setPage(0)
    setSearchSubmitted(true)

    // suggestions
    setSuggestions([])
    setSuggestError(null)
    setSuggestLoading(false)

    // fetch new data
    handleCardsDataFetch({ appendMode: false, search: text }) // override the existing set on submit
  }

  useEffect(() => {
    const handleFeedInvalidate = () => {
      setCursor(null)
      setHasMore(true)
      hasMoreRef.current = true
    }

    emitter.on('cards.feed.invalidate', handleFeedInvalidate)
    return () => emitter.off?.('cards.feed.invalidate', handleFeedInvalidate)
  }, [setCursor])

  // iterate over set and render accordingly
  return (<CardsContainer>
    {(() => {
      if (isRenderAvail) {
        return <>
          {/* Primary Data View */}
          <DataRenderWrapper>
            {renderedUsers}
            {renderedCards}
          </DataRenderWrapper>

          {/* Right-Side Panel */}
          <PreviewViewport ref={previewViewportRef}>
            <PreviewNavigation>
              <Button
                height={'38px'}
                width={'38px'}
                contents={
                  <ArrowLeftSVG style={{ 
                    height: 20, 
                    width: 20, 
                    fill: theme.textino,
                    transform: 'rotate(90deg)'
                  }}/>}
                backgroundColor={theme.atmosphericBay}
                borderColor={theme.ashBay}
                onClick={handleUpButtonPress}
                sx={{ opacity: page === 0 && 0.2 }}
              />
              <Button
                height={'38px'}
                width={'38px'}
                contents={<ArrowLeftSVG style={{ height: 20, width: 20, fill: theme.textino, transform: 'rotate(-90deg)' }}/>}
                backgroundColor={theme.atmosphericBay}
                borderColor={theme.ashBay}
                onClick={handleDownButtonPress}
              />
            </PreviewNavigation>
            
            <PreviewSlider
              theme={theme}
            >
              {renderedPreviewRows}
            </PreviewSlider>
          </PreviewViewport>
        </>
      } else {
        return <>
          <ContentUnavailableSection>
            <div>No content found given search</div>
            <div>Please reduce filters or create a Card for it!</div>
          </ContentUnavailableSection>
        </>
      }
    })()}

    <Portal node={document && document.getElementById('navbar-portal-landing')}>
      <NavBarContainer>
        <div style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          {/* Left-Hand Buttons */}
          <div style={{ display: 'flex', gap: 5 }}>
            <Button
              sx={{
                '& > button': {
                  height: 40,
                  width: 50,
                  backgroundColor: '#000',
                  margin: 0,
                  borderStyle: 'none !important'
                }
              }}
              borderRadius={'8px'}
              contents={<AppLogoEmblem/>}
              tooltipContents={'Home Page'}
              onClick={() => { navigate('/', { replace: false }) } }
            />
            <Button
              text={'Create'}
              contents={<>
                <AddSVG style={{ height: 12, width: 12 }}/>
                <div style={{ marginLeft: 6, color: theme.textino }}>Create</div>
              </>}
              sx={{
                filter: 'drop-shadow(0 3px 0.25rem rgba(0,0,0,0.15))',
                height: 40,
                '& > button': {
                  height: 40,
                  width: '80px',
                  margin: '0 !important',
                  padding: '0 10px',
                  backgroundColor: `${theme.atmosphericBay} !important`,
                }
              }}
              borderRadius={'999px'}
              effect={'rainbow-glow'}
              hoverColor={'blue'}
              onClick={() => emitModalPushEvent(<CardCreateModal/>)}
            />
          </div>
  
          {/* Center Section */}
          <div
            style={{
              display: 'flex',
              minWidth: '300px',
              maxWidth: '500px',
              position: 'relative'
            }}
            tabIndex={0}
            onFocus={() => setIsSearchSuggestFocused(true)}
            onBlur={() => setIsSearchSuggestFocused(false)}
          >
            <div
              style={{
                minWidth: 'calc(100% + 100px)',
                maxWidth: '500px',
                height: 'auto',
                position: 'absolute',
                marginBottom: 40,
                bottom: 5,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 10,
                justifyContent: 'center',
                alignItems: 'center',
                flexDirection: 'column',
                backgroundColor: theme.deepSpaceBay + 'B0',
                backdropFilter: 'blur(20px)',
                borderStyle: 'solid',
                borderWidth: '1px',
                borderColor: theme.atmosphericBay,
                display: showSuggestions ? 'flex' : 'none',
              }}
            >
              {suggestions
                ?.map((suggestion, i) => (<>
                  {(suggestions?.length > i+1) && <div style={{ height: 1, width: '100%', margin: '0 auto', backgroundColor: theme.atmosphericBay + 'B0' }}/>}
                  <Button
                    preventDefault
                    key={`suggestion#${i}`}
                    contents={
                      <div style={{
                        height: '100%',
                        width: '100%',
                        display: 'grid',
                        gridTemplateColumns: '40px 1fr',
                        justifyContent: 'left',
                        alignContent: 'center'
                      }}>
                        <div style={{ opacity: 0.3 }}>{i+1}.</div>
                        <div style={{ width: 'auto !important' }}>{suggestion?.display}</div>
                      </div>
                    }
                    backgroundColor={theme.deepSpaceBay + 'B0'}
                    sx={{
                      margin: 0,
                      padding: 0,
                      width: '100%',
                      minHeight: 38,
                      '& > button': { margin: 0 }
                    }}
                    borderStyle={'none'}
                    onClick={_=>{
                      setSearch(suggestion?.display)
                      handleSearchSubmit(suggestion?.display)
                    }}
                  />
                </>))
                ?.reverse()
              }
              <div style={{
                height: 'auto',
                width: 'calc(100% - 10px)',
                backgroundColor: theme.deeperSpaceBay,
                display: 'flex',
                gap: 4,
                fontSize: 14,
                color: theme.textino + '30',
                padding: '0 5px',
                justifyContent: 'center'
              }}>
                <div>Suggestions - </div>
                {Object
                  .entries({ bais: 'default', type: 'mixed', nsfw: 'none' })
                  .map(([key, value], i) => (<>
                    <div key={key}> {key}: {value} </div>
                    {(i+1 < 3) && <div>•</div>}
                  </>))}
              </div>
            </div>

            <CursorTrackInfoGlow
              glowColor={theme._p_purple + 'F0'}
              scale={0.4}
              sx={{ '& > div:nth-child(2)': { display: 'flex' } }}
            >
              <div style={{
                display: 'flex',
                backgroundColor: theme.atmosphericBay,
                borderRadius: '999px',
                gap: 0,
                marginRight: 3
              }}>
                <div style={{
                  height: 38,
                  width: 25,
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  position: 'relative'
                }}>
                  <SearchSVG style={{
                    marginLeft: 10,
                    height: 14,
                    width: 14,
                    fill: theme.textino + '80'
                  }}/>
                </div>

                <Field
                  text={search}
                  setText={(text) => {
                  // when typing, update the search string and relay it had not been submitted yet
                    setSearch(text)
                    setSearchSubmitted(false)
                  }}
                  toggledTags={['mention']}
                  displayCharCount={false}
                  initText={'Search...'}
                  sx={{
                    fontWeight: '300',
                    margin: 0,
                    minWidth: '300px',
                    maxWidth: '500px',
                    
                    '& > div': {
                      minHeight: '38px',
                      borderStyle: 'none',
                      backgroundColor: 'transparent',

                      '& > div': {
                        width: '100%',
                        overflow: 'visible',
                      }
                    }
                  }}
                  onSubmit={(text) => {
                    setSearch(text)
                    handleSearchSubmit(text)
                  }}
                  enterKeySubmit={true}
                  clearOnSubmit={false}
                />
              </div>

              <Button
                height={'38px'}
                width={'38px'}
                padding={0}
                margin={0}
                borderStyle={'none'}
                backgroundColor={theme.atmosphericBay}
                tooltipContents={'Refresh feed'}
                onClick={handleFeedRefresh}
                contents={
                  <RefreshSVG style={{
                    height: 16,
                    width: 16,
                    fill: theme.textino + 'A0'
                  }}/>
                }
                sx={{
                  '& > button': {
                    height: '38px',
                    width: '38px',
                    margin: 0,
                    borderRadius: '100%',
                    backgroundColor: theme.atmosphericBay,
                    padding: 0
                  }
                }}
              />
            </CursorTrackInfoGlow>

          </div>
  
          {/* User Selections */}
          <div style={{
            display: 'flex',
            justifyContent: 'right',
            alignItems: 'center',
            gap: 5
          }}>
            <UserBox
              { ...userState }
              tooltipContents={'Profile'}
            />
          </div>
        </div>
      </NavBarContainer>
    </Portal>
  </CardsContainer>)
}

CardsView.displayName = 'CardsView'
CardsView.propTypes = {
}
CardsView.defaultProps = {
}
