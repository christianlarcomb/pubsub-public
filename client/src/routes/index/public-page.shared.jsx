import React, { useEffect } from 'react'
import styled from 'styled-components'
import { useLocation, useNavigate } from 'react-router-dom'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

import AppLogoEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'
import { MENU_GROUPS } from './public-content.js'

export const PageRoot = styled.div`
  position: relative;
  min-height: 100%;
  background: #000;
  color: ${({ theme }) => theme.textino};
  isolation: isolate;
`

export const PageSurface = styled.div`
  position: relative;
  z-index: 1;
  width: min(1040px, calc(100% - 48px));
  margin: 0 auto;
  padding: calc(104px + env(safe-area-inset-top, 0px)) 0 0;

  @media (max-width: 720px) {
    width: min(100%, calc(100% - 24px));
    padding-top: calc(88px + env(safe-area-inset-top, 0px));
  }
`

export const PageHero = styled.section`
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(280px, 0.8fr);
  gap: 36px;
  align-items: end;
  padding: 72px 0 52px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    grid-template-columns: 1fr;
    gap: 24px;
    padding: 28px 0 36px;
  }
`

export const HeroCopy = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 640px;
`

export const HeroAside = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`

export const Eyebrow = styled.span`
  display: inline-flex;
  align-self: flex-start;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.72);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`

export const HeroTitle = styled.h1`
  margin: 0;
  font-size: clamp(40px, 6vw, 78px);
  line-height: 0.94;
  letter-spacing: -0.05em;
  font-weight: 560;
  color: #fff;
`

export const HeroLead = styled.p`
  margin: 0;
  max-width: 620px;
  color: rgba(255, 255, 255, 0.72);
  font-size: clamp(16px, 1.85vw, 19px);
  line-height: 1.62;
`

export const ActionRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 10px;
`

const sharedButtonStyles = `
  border-radius: 999px;
  padding: 10px 16px;
  border: 1px solid transparent;
  font-family: "Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  font-size: 15px;
  font-weight: 520;
  letter-spacing: -0.01em;
  cursor: pointer;
  transition: transform 0.2s ease, background 0.2s ease, border-color 0.2s ease, opacity 0.2s ease;

  &:hover {
    transform: translateY(-1px);
  }
`

export const PrimaryButton = styled.button`
  ${sharedButtonStyles}
  background: #fff;
  color: #000;
`

export const SecondaryButton = styled.button`
  ${sharedButtonStyles}
  background: rgba(255, 255, 255, 0.04);
  color: #fff;
  border-color: rgba(255, 255, 255, 0.12);
`

export const Section = styled.section`
  scroll-margin-top: 96px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  padding: 52px 0;

  @media (max-width: 720px) {
    padding: 40px 0;
    gap: 18px;
  }
`

export const SectionHeader = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 680px;
`

export const SectionEyebrow = styled.span`
  color: rgba(255, 255, 255, 0.52);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`

export const SectionTitle = styled.h2`
  margin: 0;
  color: #fff;
  font-size: clamp(26px, 4vw, 42px);
  line-height: 1.02;
  letter-spacing: -0.04em;
  font-weight: 540;
`

export const SectionLead = styled.p`
  margin: 0;
  color: rgba(255, 255, 255, 0.68);
  font-size: 16px;
  line-height: 1.68;
`

export const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(${({ $columns = 3 }) => $columns}, minmax(0, 1fr));
  gap: ${({ $gap = 20 }) => `${$gap}px`};

  @media (max-width: 960px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`

export const Card = styled.div`
  min-height: ${({ $minHeight = 'auto' }) => $minHeight};
  padding: 22px;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(9, 9, 11, 0.78);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.22);
  backdrop-filter: blur(20px) saturate(140%);
  -webkit-backdrop-filter: blur(20px) saturate(140%);
`

export const CardTitle = styled.h3`
  margin: 0 0 8px;
  color: #fff;
  font-size: 20px;
  font-weight: 520;
  letter-spacing: -0.03em;
`

export const CardBody = styled.p`
  margin: 0;
  color: rgba(255, 255, 255, 0.7);
  font-size: 15px;
  line-height: 1.6;
`

export const BulletList = styled.ul`
  margin: 0;
  padding-left: 18px;
  color: rgba(255, 255, 255, 0.7);
  display: grid;
  gap: 8px;
  line-height: 1.55;
`

export const StatGrid = styled(Grid)`
  grid-template-columns: repeat(4, minmax(0, 1fr));

  @media (max-width: 1100px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
`

export const StatValue = styled.div`
  color: #fff;
  font-size: clamp(30px, 5vw, 48px);
  font-weight: 640;
  line-height: 1;
  letter-spacing: -0.05em;
`

export const StatLabel = styled.div`
  margin-top: 8px;
  color: rgba(255, 255, 255, 0.62);
  font-size: 14px;
  line-height: 1.45;
`

export const InlineLink = styled.a`
  color: #fff;
  text-decoration: none;
  border-bottom: 1px solid rgba(255, 255, 255, 0.18);

  &:hover {
    border-bottom-color: rgba(255, 255, 255, 0.5);
  }
`

const FooterShell = styled.footer`
  position: relative;
  margin-top: 76px;
  padding: 35px 0;
  background: #000;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    left: 50%;
    width: 100vw;
    transform: translateX(-50%);
    background: #000;
    z-index: -1;
  }
`

const FooterGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(220px, 1.1fr) repeat(5, minmax(0, 1fr));
  gap: 32px;

  @media (max-width: 1100px) {
    grid-template-columns: 1.2fr repeat(2, minmax(0, 1fr));
  }

  @media (max-width: 820px) {
    grid-template-columns: 1fr 1fr;
  }

  @media (max-width: 620px) {
    grid-template-columns: 1fr;
  }
`

const FooterBrand = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;

  svg {
    width: 44px;
    height: 44px;
    fill: #fff;
  }
`

const FooterStatus = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: rgba(255, 255, 255, 0.68);
  font-size: 14px;

  &::before {
    content: '';
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: #1f8fff;
    box-shadow: 0 0 20px rgba(31, 143, 255, 0.7);
  }
`

const FooterColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 25px;

  @media (max-width: 620px) {
    gap: 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding-bottom: 18px;

    &:last-of-type {
      border-bottom: none;
    }
  }
`

const FooterHeading = styled.button`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0;
  border: 0;
  background: transparent;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;

  @media (min-width: 621px) {
    cursor: default;
    pointer-events: none;
  }
`

const FooterHeadingIcon = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.5);
  transform: rotate(${({ $open }) => $open ? '180deg' : '0deg'});
  transition: transform 0.2s ease, color 0.2s ease;

  svg {
    width: 10px;
    height: 10px;
    fill: currentColor;
  }

  @media (min-width: 621px) {
    display: none;
  }
`

const FooterActionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;

  @media (max-width: 620px) {
    overflow: hidden;
    max-height: ${({ $open }) => $open ? '300px' : '0'};
    opacity: ${({ $open }) => $open ? 1 : 0};
    transition: max-height 0.3s ease, opacity 0.3s ease, margin-top 0.3s ease;
    margin-top: ${({ $open }) => $open ? '8px' : '0'};
  }
`

const FooterAction = styled.button`
  padding: 0;
  border: 0;
  background: transparent;
  color: rgba(255, 255, 255, 0.6);
  text-align: left;
  font-size: 14px;
  line-height: 1.45;
  cursor: pointer;

  &:hover {
    color: #fff;
  }
`

const FooterBottom = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 20px;
  padding-top: 18px;
  margin-top: 24px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.48);
  font-size: 13px;

  @media (max-width: 620px) {
    flex-direction: column;
  }
`

export function usePublicActionHandler() {
  const navigate = useNavigate()

  return action => {
    if (action.type === 'route') navigate(action.to)
    if (action.type === 'url') window.location.assign(action.href)
    if (action.type === 'mail') window.location.href = action.href
    if (action.type === 'external') window.open(action.href, '_blank', 'noopener,noreferrer')
  }
}

export function useHashAnchorNavigation() {
  const location = useLocation()

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: 'auto' })
      return
    }

    const targetId = location.hash.replace('#', '')
    const target = document.getElementById(targetId)
    if (!target) return

    const timer = window.setTimeout(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 80)

    return () => window.clearTimeout(timer)
  }, [location.pathname, location.hash])
}

export function usePublicPageMeta ({ title, description }) {
  const location = useLocation()

  useEffect(() => {
    if (title) document.title = title

    if (!description) return undefined

    const existing = document.querySelector('meta[name="description"]')
    if (existing) {
      existing.setAttribute('content', description)
      return undefined
    }

    const meta = document.createElement('meta')
    meta.setAttribute('name', 'description')
    meta.setAttribute('content', description)
    document.head.appendChild(meta)

    return undefined
  }, [location.pathname, title, description])
}

export function PublicSiteFooter() {
  const handleAction = usePublicActionHandler()
  const [openSectionId, setOpenSectionId] = React.useState(null)

  const toggleSection = id => {
    setOpenSectionId(current => current === id ? null : id)
  }

  return (
    <FooterShell>
      <FooterGrid>
        <FooterBrand>
          <AppLogoEmblem />
          <FooterStatus>Let&apos;s stream.</FooterStatus>
        </FooterBrand>

        {MENU_GROUPS.map(group => {
          const isOpen = openSectionId === group.id
          
          return (
            <FooterColumn key={group.id}>
              <FooterHeading onClick={() => toggleSection(group.id)}>
                {group.label}
                <FooterHeadingIcon $open={isOpen}>
                  <svg viewBox="0 0 10 10">
                    <path d="M1.5 3.5L5 7l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </svg>
                </FooterHeadingIcon>
              </FooterHeading>
              
              <FooterActionList $open={isOpen}>
                {group.items.map(item => (
                  <FooterAction key={item.id} type='button' onClick={() => handleAction(item.action)}>
                    {item.label}
                  </FooterAction>
                ))}
              </FooterActionList>
            </FooterColumn>
          )
        })}
      </FooterGrid>

      <FooterBottom>
        <div>Get access to the beta, review the public structure, or contact the team directly.</div>
        <div>Copyright © 2022-2026 PubSub Global Inc. All rights reserved.</div>
      </FooterBottom>
    </FooterShell>
  )
}
