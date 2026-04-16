// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Legal
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useContext, useEffect, useMemo, useState } from 'react'
import styled, { ThemeContext } from 'styled-components'
import { useLocation } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MISC_COLORS } from '../../constants/themes.constants.js'

const LegalContainer = styled.div`
  -webkit-user-select: none;
  user-select:         none;
  a { color: ${MISC_COLORS.link.default} }
  margin-top: 70px;
`

const ContentContainer = styled.div`
  overflow-x:      hidden;
  position:        relative;
  display:         grid;
  justify-content: center;
`

const ContentWrapper = styled.div`
  width:     100vw;
  max-width: 1200px;
`

const DraftBanner = styled.div`
  background-color: #860909;
  color: white;
  padding: 20px;
  text-align: center;
  font-weight: bold;
  font-size: 18px;
  margin: 20px 0;
  border-radius: 0px;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
`

const TermsAndConditions = styled.div`
  padding:     20px;
  text-align:  justify;
  line-height: 1.2;

  h1 { 
    font-size: 34px; 
    margin-top: 30px;
    margin-bottom: 10px;
    line-height: 1.3;
  }
  h2 { 
    font-size: 24px; 
    margin: 25px 0 10px 0;
    line-height: 1.3;
  }
  h3 { 
    font-size: 20px; 
    margin: 20px 0 8px 0;
    line-height: 1.3;
  }
  h4 {
    font-size: 18px;
    margin: 15px 0 8px 0;
    line-height: 1.3;
  }

  p {
    margin: 4px 0;
    line-height: 1.2;
    opacity: 0.7;
  }

  ul, ol {
    margin: 10px 0;
    padding-left: 40px;
    opacity: 0.7;
  }

  #table-of-contents + h3 + ol {
    opacity: 1;
  }

  li {
    margin: 2px 0;
    line-height: 1.5;
  }

  strong {
    font-weight: 600;
  }

  a { 
    color: ${MISC_COLORS.link.default};
    text-decoration: underline;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    margin: 15px 0;
  }

  th, td {
    border: 1px solid ${props => props?.theme?.atmosphericBay || '#ddd'};
    padding: 10px;
    text-align: left;
    line-height: 1.4;
  }

  td {
    opacity: 0.7;
  }

  th {
    background-color: ${props => props?.theme?.liteSpaceBay || '#f5f5f5'};
    font-weight: bold;
  }

  hr {
    margin: 20px 0;
    border: none;
    border-top: 1px solid ${props => props?.theme?.atmosphericBay || '#ddd'};
  }

  blockquote {
    border-left: 4px solid ${MISC_COLORS.link.default};
    padding-left: 20px;
    margin: 15px 0;
    opacity: 0.8;
  }

  code {
    background-color: ${props => props?.theme?.liteSpaceBay || '#f5f5f5'};
    padding: 2px 6px;
    border-radius: 3px;
    font-family: monospace;
  }

  color: ${props => props?.theme?.textino};
`

const DocTabs = styled.div`
  display: flex;
  gap: 10px;
  padding: 0 20px;
  margin: 10px 0 0 0;
  flex-wrap: wrap;
`

const DocTab = styled.button`
  border: 1px solid ${props => props?.theme?.atmosphericBay || '#ddd'};
  background: ${props => props?.$active ? (props?.theme?.liteSpaceBay || '#f5f5f5') : 'transparent'};
  color: ${props => props?.theme?.textino};
  padding: 10px 12px;
  cursor: pointer;
  font-weight: 600;
  opacity: ${props => props?.$active ? 1 : 0.75};
  &:hover { opacity: 1; }
`

const LEGAL_DOCS = [
  { id: 'TERMS_OF_SERVICE', label: 'Terms of Service', path: '/legal/TERMS_OF_SERVICE.md', isDraft: true },
  { id: 'TRADEMARK_POLICY', label: 'Trademark Policy', path: '/legal/TRADEMARK_POLICY.md', isDraft: true },
]

function getDocFromLocation (location) {
  const params = new URLSearchParams(location.search || '')
  const requested = (params.get('doc') || '').toUpperCase()
  return LEGAL_DOCS.find(d => d.id === requested) || LEGAL_DOCS[0]
}


export default
function Legal () {
  const theme = useContext(ThemeContext)
  const location = useLocation()
  const [markdownContent, setMarkdownContent] = useState('')
  const activeDoc = useMemo(() => getDocFromLocation(location), [location])

  useEffect(() => {
    setMarkdownContent('')
    fetch(activeDoc.path)
      .then(response => {
        if (!response.ok) {
          throw new Error(`Failed to load ${activeDoc.label}`)
        }
        return response.text()
      })
      .then(text => setMarkdownContent(text))
      .catch(error => {
        console.error(`Error loading ${activeDoc.label}:`, error)
        setMarkdownContent(`# Error Loading ${activeDoc.label}\n\nPlease contact support at legal@pubsubllc.com`)
      })
  }, [activeDoc])

  useEffect(() => {
    // Handle anchor navigation
    if (location.hash) {
      const id = location.hash.substring(1)
      const element = document.getElementById(id)
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: 'smooth' })
        }, 100)
      }
    }
  }, [location.hash, markdownContent])

  const RenderTermsOfService = () => {
    if (!markdownContent) {
      return (
        <TermsAndConditions theme={theme}>
          <div style={{ textAlign: 'center', padding: '50px' }}>
            <h2>Loading {activeDoc.label}...</h2>
          </div>
        </TermsAndConditions>
      )
    }

    const setDoc = (docId) => {
      const params = new URLSearchParams(location.search || '')
      params.set('doc', docId)
      window.history.replaceState(null, '', `${location.pathname}?${params.toString()}${location.hash || ''}`)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }

    return (
      <TermsAndConditions theme={theme}>
        <DocTabs>
          {LEGAL_DOCS.map(d => (
            <DocTab
              key={d.id}
              theme={theme}
              $active={d.id === activeDoc.id}
              onClick={() => setDoc(d.id)}
              type="button"
            >
              {d.label}
            </DocTab>
          ))}
        </DocTabs>

        {activeDoc.isDraft && (
          <DraftBanner>
            ⚠️ DRAFT STATUS - This legal document is currently under review and subject to change ⚠️
          </DraftBanner>
        )}
        
        <ReactMarkdown 
          remarkPlugins={[remarkGfm]}
          components={{
            // Add ids to headers for anchor navigation
            // eslint-disable-next-line react/prop-types
            h1: ({...props}) => <h1 id={props.children?.[0]?.toString().toLowerCase().replace(/[^\w]+/g, '-')} {...props} />,
            // eslint-disable-next-line react/prop-types
            h2: ({...props}) => <h2 id={props.children?.[0]?.toString().toLowerCase().replace(/[^\w]+/g, '-')} {...props} />,
            // eslint-disable-next-line react/prop-types
            h3: ({...props}) => <h3 id={props.children?.[0]?.toString().toLowerCase().replace(/[^\w]+/g, '-')} {...props} />,
          }}
        >
          {markdownContent}
        </ReactMarkdown>
      </TermsAndConditions>
    )
  }

  return (
    <LegalContainer>
      <ContentContainer>
        <ContentWrapper>
          <RenderTermsOfService/>
        </ContentWrapper>
      </ContentContainer>
    </LegalContainer>
  )
}
