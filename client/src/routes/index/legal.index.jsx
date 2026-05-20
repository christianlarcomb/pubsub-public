import React, { useEffect, useMemo, useState } from 'react'
import PropTypes from 'prop-types'
import styled from 'styled-components'
import { useLocation } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import {
  PageRoot,
  PageSurface,
  PageHero,
  HeroCopy,
  HeroAside,
  Eyebrow,
  HeroTitle,
  HeroLead,
  Card,
  CardTitle,
  CardBody,
  PublicSiteFooter,
  useHashAnchorNavigation
} from './public-page.shared.jsx'

const LegalFrame = styled(Card)`
  padding: 0;
  overflow: hidden;
`

const DocTabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: 20px 20px 0;
`

const DocTab = styled.button`
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: ${({ $active }) => $active ? 'rgba(255, 255, 255, 0.08)' : 'transparent'};
  color: #fff;
  padding: 10px 14px;
  border-radius: 999px;
  cursor: pointer;
  opacity: ${({ $active }) => $active ? 1 : 0.72};

  &:hover {
    opacity: 1;
  }
`

const DraftBanner = styled.div`
  margin: 18px 20px 0;
  padding: 14px 16px;
  border-radius: 18px;
  background: rgba(134, 9, 9, 0.22);
  border: 1px solid rgba(255, 130, 130, 0.24);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
`

const createHeadingId = children =>
  React.Children.toArray(children)
    .map(child => {
      if (typeof child === 'string' || typeof child === 'number') return child.toString()
      return ''
    })
    .join(' ')
    .toLowerCase()
    .replace(/[^\w]+/g, '-')
    .replace(/^-+|-+$/g, '')

const MarkdownH1 = ({ children, ...props }) => (
  <h1 id={createHeadingId(children)} {...props}>{children}</h1>
)

const MarkdownH2 = ({ children, ...props }) => (
  <h2 id={createHeadingId(children)} {...props}>{children}</h2>
)

const MarkdownH3 = ({ children, ...props }) => (
  <h3 id={createHeadingId(children)} {...props}>{children}</h3>
)

MarkdownH1.propTypes = {
  children: PropTypes.node
}

MarkdownH2.propTypes = {
  children: PropTypes.node
}

MarkdownH3.propTypes = {
  children: PropTypes.node
}

const LegalContent = styled.div`
  padding: 24px 20px 20px;
  color: ${({ theme }) => theme.textino};

  h1 {
    margin: 24px 0 10px;
    font-size: 34px;
    line-height: 1.1;
    letter-spacing: -0.04em;
  }

  h2 {
    margin: 22px 0 10px;
    font-size: 26px;
    line-height: 1.15;
    letter-spacing: -0.03em;
  }

  h3 {
    margin: 18px 0 8px;
    font-size: 20px;
    line-height: 1.2;
    letter-spacing: -0.02em;
  }

  h4 {
    margin: 16px 0 8px;
    font-size: 17px;
    line-height: 1.25;
  }

  p, li {
    color: rgba(255, 255, 255, 0.72);
    line-height: 1.65;
  }

  p {
    margin: 0 0 12px;
  }

  ul, ol {
    margin: 0 0 14px;
    padding-left: 22px;
  }

  li + li {
    margin-top: 6px;
  }

  a {
    color: #fff;
    text-decoration: underline;
  }

  strong {
    color: #fff;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 18px 0;
  }

  th, td {
    padding: 12px;
    text-align: left;
    vertical-align: top;
    border: 1px solid rgba(255, 255, 255, 0.12);
  }

  th {
    color: #fff;
    background: rgba(255, 255, 255, 0.04);
  }

  blockquote {
    margin: 16px 0;
    padding-left: 16px;
    border-left: 3px solid rgba(255, 255, 255, 0.18);
  }

  code {
    padding: 2px 6px;
    border-radius: 8px;
    background: rgba(255, 255, 255, 0.06);
  }

  hr {
    border: 0;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    margin: 24px 0;
  }
`

const LoadingState = styled.div`
  padding: 42px 20px;
  color: rgba(255, 255, 255, 0.7);
  text-align: center;
`

const LEGAL_DOCS = [
  { id: 'TERMS_OF_SERVICE', label: 'Terms of Service', path: '/legal-docs/TERMS_OF_SERVICE.md', isDraft: true },
  { id: 'TRADEMARK_POLICY', label: 'Trademark Policy', path: '/legal-docs/TRADEMARK_POLICY.md', isDraft: true }
]

function getDocFromLocation(location) {
  const params = new URLSearchParams(location.search || '')
  const requested = (params.get('doc') || '').toUpperCase()
  return LEGAL_DOCS.find(doc => doc.id === requested) || LEGAL_DOCS[0]
}

export default function Legal() {
  const location = useLocation()
  const [markdownContent, setMarkdownContent] = useState('')
  const activeDoc = useMemo(() => getDocFromLocation(location), [location])

  useHashAnchorNavigation()

  useEffect(() => {
    setMarkdownContent('')
    fetch(activeDoc.path)
      .then(response => {
        if (!response.ok) throw new Error(`Failed to load ${activeDoc.label}`)
        return response.text()
      })
      .then(text => setMarkdownContent(text))
      .catch(error => {
        console.error(`Error loading ${activeDoc.label}:`, error)
        setMarkdownContent(`# Error Loading ${activeDoc.label}\n\nPlease contact support at legal@pubsubllc.com`)
      })
  }, [activeDoc])

  useEffect(() => {
    if (!location.hash || !markdownContent) return undefined

    const timer = window.setTimeout(() => {
      const id = location.hash.substring(1)
      const element = document.getElementById(id)
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }, 120)

    return () => window.clearTimeout(timer)
  }, [location.hash, markdownContent])

  const setDoc = docId => {
    const params = new URLSearchParams(location.search || '')
    params.set('doc', docId)
    window.history.replaceState(null, '', `${location.pathname}?${params.toString()}${location.hash || ''}`)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Legal</Eyebrow>
            <HeroTitle>Public documents, cleaner presentation, same source material.</HeroTitle>
            <HeroLead>
              The legal page keeps the markdown-driven document flow, but it now lives inside the same public site system as the rest of the index routes.
            </HeroLead>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Document model</CardTitle>
              <CardBody>
                Legal content is still loaded from markdown in the public directory so document updates remain separate from layout code.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <LegalFrame>
          <DocTabs>
            {LEGAL_DOCS.map(doc => (
              <DocTab
                key={doc.id}
                type='button'
                $active={doc.id === activeDoc.id}
                onClick={() => setDoc(doc.id)}
              >
                {doc.label}
              </DocTab>
            ))}
          </DocTabs>

          {activeDoc.isDraft && (
            <DraftBanner>
              Draft status: this legal document is under review and may change before final publication.
            </DraftBanner>
          )}

          {!markdownContent ? (
            <LoadingState>Loading {activeDoc.label}...</LoadingState>
          ) : (
            <LegalContent>
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  h1: MarkdownH1,
                  h2: MarkdownH2,
                  h3: MarkdownH3
                }}
              >
                {markdownContent}
              </ReactMarkdown>
            </LegalContent>
          )}
        </LegalFrame>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
