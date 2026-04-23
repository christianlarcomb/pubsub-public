// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name IndexNavBar
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */
import React, { useEffect, useState } from 'react'
import styled, { css, keyframes } from 'styled-components'
import { useLocation, useNavigate } from 'react-router-dom'

import AppLogoEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'
import XIcon from '../../assets/svgs/x.svg?react'
import AngleRightIcon from '../../assets/svgs/angle-right.svg?react'
import { useJwt } from '../../state_management/contexts/JwtContextProvider.js'
import { getRuntimeMode } from '../../scripts/buildServiceUrl.js'
import { MENU_GROUPS, SIGN_IN_URL } from './public-content.js'

const mobileSheetDropIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(-18px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`

const mobileItemFadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`

const pathMatches = (currentPath, targetPath) => {
  if (targetPath === '/') return currentPath === '/'
  return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)
}

const Container = styled.nav`
  z-index: 9999;
  position: fixed;
  top: ${({ $hasAccessModeTag }) => $hasAccessModeTag ? '21px' : '0'};
  left: 0;
  width: 100%;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: rgba(6, 6, 8, 0.62);
    backdrop-filter: blur(24px) saturate(145%);
    -webkit-backdrop-filter: blur(24px) saturate(145%);
    pointer-events: none;
  }
`

const Wrapper = styled.div`
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 1200px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
`

const LeftSection = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-start;
  flex: 1;
`

const CenterSection = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 25px;

  @media (max-width: 900px) {
    display: none;
  }
`

const RightSection = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 20px;
  flex: 1;
`

const DesktopMenuGroup = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  height: 56px;
`

const LogoButton = styled.button`
  display: flex;
  align-items: center;
  padding: 0;
  background: transparent;
  border: 0;
  cursor: pointer;

  svg {
    height: 24px;
    width: auto;
    fill: #fff;
    transition: opacity 0.2s ease;
  }

  &:hover svg {
    opacity: 0.8;
  }
`

const NavLink = styled.button`
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 15px;
  font-weight: 440;
  letter-spacing: -0.01em;
  line-height: 1;
  color: ${({ $active }) => $active ? '#fff' : 'rgba(255, 255, 255, 0.6)'};
  transition: color 0.2s ease;

  &:hover {
    color: #fff;
  }
`

const DropdownPanel = styled.div`
  position: absolute;
  top: calc(100% - 2px);
  left: 50%;
  transform: translateX(-50%);
  width: fit-content;
  max-width: calc(100vw - 32px);
  border-radius: 22px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(14, 14, 16, 0.86);
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(28px) saturate(150%);
  -webkit-backdrop-filter: blur(28px) saturate(150%);
  display: ${({ $open }) => $open ? 'grid' : 'none'};
  grid-template-columns: repeat(2, 225px);
  gap: 5px;
  overflow: hidden;
`

const DropdownItem = styled.button`
  display: flex;
  background: transparent;
  align-items: flex-start;
  gap: 12px;
  width: 225px;
  text-align: left;
  border: 0;
  padding: 12px;
  color: #ffffff74;
  cursor: pointer;
  transition: background 0.18s ease, transform 0.18s ease;
  opacity: 0.5;

  &:hover {
    color: #fff;
    opacity: 1;
  }
`

const ItemBadge = styled.span`
  height: 36px;
  width: 36px;
  min-width: 36px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.94);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
`

const ItemBody = styled.span`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`

const ItemLabel = styled.span`
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: #fff;
`

const ItemDescription = styled.span`
  font-size: 13px;
  line-height: 1.35;
  color: rgba(255, 255, 255, 0.6);
`

const LoginLink = styled(NavLink)`
  @media (max-width: 900px) {
    display: none;
  }
`

const ActionButton = styled.button`
  background: #fff;
  color: #000;
  border: 0;
  border-radius: 999px;
  padding: 6px 12px;
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 15px;
  font-weight: 520;
  letter-spacing: -0.01em;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease;

  &:hover {
    transform: scale(1.03);
    background: #f0f0f0;
  }

  &:active {
    transform: scale(0.97);
  }

  @media (max-width: 900px) {
    display: none;
  }
`

const MobileMenuButton = styled.button`
  display: none;
  height: 32px;
  width: 32px;
  border: 0;
  background: transparent;
  color: #fff;
  cursor: pointer;
  font-size: 18px;

  @media (max-width: 900px) {
    display: grid;
    place-items: center;
  }
`

const MobileMenuIcon = styled.span`
  display: flex;
  flex-direction: column;
  gap: 4px;
`

const MobileMenuBar = styled.span`
  display: block;
  width: 18px;
  height: 1.5px;
  border-radius: 999px;
  background: currentColor;
`

const MobileIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;

  svg {
    width: 14px;
    height: 14px;
    fill: currentColor;
  }
`

const MobileSheet = styled.div`
  position: fixed;
  top: ${({ $hasAccessModeTag }) => $hasAccessModeTag ? '77px' : '56px'};
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9998;
  display: flex;
  flex-direction: column;
  padding: 24px 20px 28px;
  background: rgba(0, 0, 0, 0.98);
  overflow-y: auto;
  opacity: ${({ $open }) => $open ? 1 : 0};
  visibility: ${({ $open }) => $open ? 'visible' : 'hidden'};
  pointer-events: ${({ $open }) => $open ? 'auto' : 'none'};
  transform: ${({ $open }) => $open ? 'translateY(0)' : 'translateY(-18px)'};
  transition: opacity 0.24s ease, transform 0.24s ease, visibility 0.24s ease;
  ${({ $open }) => $open && css`
    animation: ${mobileSheetDropIn} 0.28s ease both;
  `}

  @media (min-width: 901px) {
    display: none;
  }
`

const MobileMenuContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`

const MobileTopLevelButton = styled.button`
  width: 100%;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.74);
  padding: 14px 0;
  text-align: left;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 16px;
  font-weight: 440;
  letter-spacing: -0.01em;
  cursor: pointer;
  opacity: ${({ $menuOpen }) => $menuOpen ? 1 : 0};
  ${({ $menuOpen, $delay = 0 }) => $menuOpen && css`
    animation: ${mobileItemFadeIn} 0.28s ease both;
    animation-delay: ${$delay}ms;
  `}

  &:hover {
    color: #fff;
  }
`

const MobileTopicSection = styled.div`
  display: flex;
  flex-direction: column;
`

const MobileTopicItems = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 2px 0 14px;
  padding: 6px 0 0;
  max-height: ${({ $open }) => $open ? '320px' : '0'};
  opacity: ${({ $open }) => $open ? 1 : 0};
  overflow: hidden;
  transition: max-height 0.26s ease, opacity 0.22s ease;
`

const MobileTopicItem = styled.button`
  width: 100%;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  text-align: left;
  padding: 2px 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 12px;
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 15px;
  font-weight: 430;
  letter-spacing: -0.01em;
  opacity: ${({ $open }) => $open ? 1 : 0};
  ${({ $open, $delay = 0 }) => $open && css`
    animation: ${mobileItemFadeIn} 0.24s ease both;
    animation-delay: ${$delay}ms;
  `}

  &:hover {
    color: #fff;
  }
`

const MobileTopicItemLabel = styled.span`
  display: inline-flex;
  align-items: center;
  min-width: 0;
`

const MobileTopicIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.5);
  transform: rotate(${({ $open }) => $open ? '90deg' : '0deg'});
  transition: transform 0.2s ease, color 0.2s ease;

  svg {
    width: 12px;
    height: 12px;
    fill: currentColor;
  }
`

const MobileFooterActions = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: auto;
  padding-top: 28px;
  opacity: ${({ $menuOpen }) => $menuOpen ? 1 : 0};
  ${({ $menuOpen }) => $menuOpen && css`
    animation: ${mobileItemFadeIn} 0.32s ease both;
    animation-delay: 160ms;
  `}
`

const MobileTextLink = styled.button`
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.74);
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 15px;
  font-weight: 440;
  letter-spacing: -0.01em;
  cursor: pointer;
`

const MobilePrimaryButton = styled.button`
  width: fit-content;
  border: 0;
  border-radius: 999px;
  padding: 6px 12px;
  background: #fff;
  color: #000;
  font-size: 15px;
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-weight: 520;
  letter-spacing: -0.01em;
  cursor: pointer;
`

export default
function IndexNavBar () {
  const navigate = useNavigate()
  const location = useLocation()
  const { sjwt, ajwt } = useJwt()
  const isGmIslandMode = getRuntimeMode() === 'private'
  const isLoggedIn = !!(sjwt && ajwt)
  const path = location.pathname
  const [openMenu, setOpenMenu] = useState(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [expandedMobileGroupId, setExpandedMobileGroupId] = useState(null)

  useEffect(() => {
    setOpenMenu(null)
    setMobileOpen(false)
    setExpandedMobileGroupId(null)
  }, [path])

  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow
    const originalDocumentOverflow = document.documentElement.style.overflow

    if (mobileOpen) {
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
    }

    return () => {
      document.body.style.overflow = originalBodyOverflow
      document.documentElement.style.overflow = originalDocumentOverflow
    }
  }, [mobileOpen])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 900 && mobileOpen) {
        setMobileOpen(false)
        setExpandedMobileGroupId(null)
      }
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [mobileOpen])

  const groupedMenus = MENU_GROUPS
  const activeGroupId = groupedMenus.find(group =>
    group.activePaths.some(activePath => pathMatches(path, activePath))
  )?.id ?? null

  const handleAction = action => {
    if (action.type === 'route') navigate(action.to)
    if (action.type === 'url') window.location.assign(action.href)
    if (action.type === 'mail') window.location.href = action.href
    if (action.type === 'external') window.open(action.href, '_blank', 'noopener,noreferrer')
    setOpenMenu(null)
    setMobileOpen(false)
    setExpandedMobileGroupId(null)
  }

  const toggleMobileMenu = () => {
    setMobileOpen(current => {
      const next = !current
      if (!next) setExpandedMobileGroupId(null)
      return next
    })
  }

  return (
    <>
      <Container $hasAccessModeTag={isGmIslandMode}>
        <Wrapper>
          <LeftSection>
            <LogoButton onClick={() => navigate('/')}>
              <AppLogoEmblem />
            </LogoButton>
          </LeftSection>

          <CenterSection>
            {groupedMenus.map(group => (
              <DesktopMenuGroup
                key={group.id}
                onMouseEnter={() => setOpenMenu(group.id)}
                onMouseLeave={() => setOpenMenu(current => current === group.id ? null : current)}
              >
                <NavLink
                  onClick={() => navigate(group.path)}
                  $active={openMenu === group.id || activeGroupId === group.id}
                >
                  {group.label}
                </NavLink>
                <DropdownPanel $open={openMenu === group.id}>
                  {group.items.map(item => (
                    <DropdownItem key={item.id} onClick={() => handleAction(item.action)}>
                      <ItemBadge>{item.badge}</ItemBadge>
                      <ItemBody>
                        <ItemLabel>{item.label}</ItemLabel>
                        <ItemDescription>{item.description}</ItemDescription>
                      </ItemBody>
                    </DropdownItem>
                  ))}
                </DropdownPanel>
              </DesktopMenuGroup>
            ))}
          </CenterSection>

          <RightSection>
            {!isLoggedIn && (
              <LoginLink
                onClick={() => window.location.assign(SIGN_IN_URL)}
                $active={path.startsWith('/login') || path.startsWith('/register')}
              >
                Login
              </LoginLink>
            )}
            <ActionButton onClick={() => navigate(isLoggedIn ? '/app' : '/early-access')}>
              {isLoggedIn ? 'Open App' : 'Get Access'}
            </ActionButton>
            <MobileMenuButton onClick={toggleMobileMenu} aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>
              {mobileOpen
                ? (
                  <MobileIcon>
                    <XIcon />
                  </MobileIcon>
                )
                : (
                  <MobileMenuIcon>
                    <MobileMenuBar />
                    <MobileMenuBar />
                  </MobileMenuIcon>
                )}
            </MobileMenuButton>
          </RightSection>
        </Wrapper>
      </Container>

      <MobileSheet $open={mobileOpen} $hasAccessModeTag={isGmIslandMode}>
        <MobileMenuContent>
          {groupedMenus.map((group, index) => {
            const isExpanded = expandedMobileGroupId === group.id

            return (
              <MobileTopicSection key={group.id}>
                <MobileTopLevelButton
                  onClick={() => setExpandedMobileGroupId(current => current === group.id ? null : group.id)}
                  $menuOpen={mobileOpen}
                  $delay={index * 45}
                >
                  <span>{group.label}</span>
                  <MobileTopicIndicator $open={isExpanded}>
                    <AngleRightIcon />
                  </MobileTopicIndicator>
                </MobileTopLevelButton>
                <MobileTopicItems $open={isExpanded}>
                  {group.items.map((item, itemIndex) => (
                    <MobileTopicItem
                      key={item.id}
                      onClick={() => handleAction(item.action)}
                      $open={isExpanded}
                      $delay={itemIndex * 40}
                    >
                      <ItemBadge>{item.badge}</ItemBadge>
                      <MobileTopicItemLabel>{item.label}</MobileTopicItemLabel>
                    </MobileTopicItem>
                  ))}
                </MobileTopicItems>
              </MobileTopicSection>
            )
          })}
        </MobileMenuContent>

        <MobileFooterActions $menuOpen={mobileOpen}>
          {!isLoggedIn && (
            <MobileTextLink onClick={() => handleAction({ type: 'url', href: SIGN_IN_URL })}>
              Login
            </MobileTextLink>
          )}
          <MobilePrimaryButton onClick={() => handleAction({ type: 'route', to: isLoggedIn ? '/app' : '/early-access' })}>
            {isLoggedIn ? 'Open App' : 'Get Access'}
          </MobilePrimaryButton>
        </MobileFooterActions>
      </MobileSheet>
    </>
  )
}
