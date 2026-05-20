import React, { useState } from 'react'
import PropTypes from 'prop-types'
import styled from 'styled-components'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../constants/viewport.constants.js'

const DetailPanelShell = styled.div`
  height: 100%;
  width: 100%;
  background-color: ${props => props.theme.deepSpaceBay};
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 2px solid ${props => props.theme.atmosphericBay};
  border-radius: 18px;
  box-sizing: border-box;
`

const DetailPanelBody = styled.div`
  flex: 1 1 auto;
  overflow-y: auto;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    padding-top: ${props => props.$mobileTopInset ? '44px' : '0'};
    scroll-padding-top: ${props => props.$mobileTopInset ? '44px' : '0'};
  }
`

const DetailPanelSection = styled.div`
  border-bottom: 1px solid ${props => props.theme.atmosphericBay};
`

const DetailPanelSectionContent = styled.div`
  padding: 0px 18px 18px;
`

const DetailPanelSectionTitle = styled.div`
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  opacity: 0.45;
`

const DetailPanelSectionHeader = styled.button`
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 18px;
  margin: 0;
  background: transparent;
  border: none;
  box-sizing: border-box;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, filter 120ms ease;

  &:hover {
    background: ${props => props.theme.atmosphericBay};
  }

  &:active {
    background: ${props => props.theme.liteSpaceBay};
    filter: none;
  }
`

const DetailPanelSectionHeaderLabel = styled.div`
  flex: 1 1 auto;
  min-width: 0;
`

const DetailPanelSectionToggle = styled.div`
  font-size: 12px;
  opacity: 0.6;
`

const DetailPanelStatGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
`

const DetailPanelStatCard = styled.div`
  padding: 12px;
  border-radius: 14px;
  background: ${props => props.theme.atmosphericBay};
`

const DetailPanelMemberList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const DetailPanelMemberRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`

const DetailPanelMentionsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`

const DetailPanelMentionRow = styled.div`
  padding: 12px;
  border-radius: 14px;
  background: ${props => props.theme.atmosphericBay};
  font-size: 13px;
  transition: background-color 120ms ease, filter 120ms ease;

  &:hover {
    filter: brightness(1.1);
  }

  &:active {
    background: ${props => props.theme.ashBay};
    filter: none;
  }
`

const DetailPanelEmptyState = styled.div`
  height: 100%;
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
  color: ${props => props.theme.textino + '40'};
  padding: 24px;
  box-sizing: border-box;
  font-size: 13px;
`

const formatMessageCount = (value) => {
  const count = Number(value) || 0

  if (count < 1000) return count.toLocaleString('en-US')

  if (count >= 1000000) {
    return `${Math.floor(count / 1000000)}m`
  }

  const shorthand = Math.floor(count / 100) / 10
  return `${Number.isInteger(shorthand) ? shorthand.toFixed(0) : shorthand.toFixed(1)}k`
}

function DetailPanel ({ members, mentions, online, messageCount, mobileTopInset }) {
  const [collapsedSections, setCollapsedSections] = useState({
    members: false,
    mentions: false
  })

  const toggleSection = (sectionKey) => {
    setCollapsedSections(previous => ({
      ...previous,
      [sectionKey]: !previous[sectionKey]
    }))
  }

  return (
    <DetailPanelShell>
      <DetailPanelBody $mobileTopInset={mobileTopInset}>
        <DetailPanelSection>
          <DetailPanelSectionContent>
            <DetailPanelSectionTitle>
              <div style={{ marginTop: 18 }}>Overview</div>
            </DetailPanelSectionTitle>

            <DetailPanelStatGrid>
              <DetailPanelStatCard>
                <div style={{ fontSize: 11, opacity: 0.55, textTransform: 'uppercase', letterSpacing: 0.8 }}>Members</div>
                <div style={{ marginTop: 10, fontSize: 24 }}>{members.length}</div>
              </DetailPanelStatCard>

              <DetailPanelStatCard>
                <div style={{ fontSize: 11, opacity: 0.55, textTransform: 'uppercase', letterSpacing: 0.8 }}>Online</div>
                <div style={{ marginTop: 10, fontSize: 24 }}>{online}</div>
              </DetailPanelStatCard>

              <DetailPanelStatCard>
                <div style={{ fontSize: 11, opacity: 0.55, textTransform: 'uppercase', letterSpacing: 0.8 }}>Messages</div>
                <div style={{ marginTop: 10, fontSize: 24 }}>{formatMessageCount(messageCount)}</div>
              </DetailPanelStatCard>
            </DetailPanelStatGrid>
          </DetailPanelSectionContent>
        </DetailPanelSection>

        <DetailPanelSection>
          <DetailPanelSectionHeader onClick={() => toggleSection('members')}>
            <DetailPanelSectionHeaderLabel>
              <DetailPanelSectionTitle>Members</DetailPanelSectionTitle>
            </DetailPanelSectionHeaderLabel>
            <DetailPanelSectionToggle>{collapsedSections.members ? '+' : '-'}</DetailPanelSectionToggle>
          </DetailPanelSectionHeader>

          {!collapsedSections.members && (
            <DetailPanelSectionContent>
              {members.length ? (
                <DetailPanelMemberList>
                  {members.map(member => (
                    <DetailPanelMemberRow key={member.key}>
                      {member.avatar}

                      <div style={{ minWidth: 0 }}>
                        <div style={{ color: member.color }}>
                          {member.name}
                        </div>
                        <div style={{ marginTop: 4, fontSize: 12, opacity: 0.55 }}>
                          {member.meta}
                        </div>
                      </div>
                    </DetailPanelMemberRow>
                  ))}
                </DetailPanelMemberList>
              ) : (
                <DetailPanelEmptyState style={{ height: 'auto', minHeight: 96, padding: 0 }}>
                  <div>No member details yet.</div>
                </DetailPanelEmptyState>
              )}
            </DetailPanelSectionContent>
          )}
        </DetailPanelSection>

        <DetailPanelSection>
          <DetailPanelSectionHeader onClick={() => toggleSection('mentions')}>
            <DetailPanelSectionHeaderLabel>
              <DetailPanelSectionTitle>Mentions</DetailPanelSectionTitle>
            </DetailPanelSectionHeaderLabel>
            <DetailPanelSectionToggle>{collapsedSections.mentions ? '+' : '-'}</DetailPanelSectionToggle>
          </DetailPanelSectionHeader>

          {!collapsedSections.mentions && (
            <DetailPanelSectionContent>
              {mentions.length ? (
                <DetailPanelMentionsList>
                  {mentions.map(mention => (
                    <DetailPanelMentionRow
                      key={mention.key}
                      role={mention.onClick ? 'button' : undefined}
                      tabIndex={mention.onClick ? 0 : undefined}
                      onClick={mention.onClick}
                      onKeyDown={event => {
                        if (!mention.onClick) return
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          mention.onClick()
                        }
                      }}
                      style={{ cursor: mention.onClick ? 'pointer' : 'default' }}
                    >
                      {mention.authorName && (
                        <div style={{ color: mention.authorColor }}>
                          {mention.authorName}
                        </div>
                      )}
                      <div style={{ marginTop: mention.authorName ? 6 : 0, lineHeight: 1.35 }}>
                        {mention.text}
                      </div>
                      <div style={{ marginTop: 6, fontSize: 12, opacity: 0.55 }}>
                        {mention.timestamp}
                      </div>
                    </DetailPanelMentionRow>
                  ))}
                </DetailPanelMentionsList>
              ) : (
                <DetailPanelEmptyState style={{ height: 'auto', minHeight: 96, padding: 0 }}>
                  <div>No mentions yet...</div>
                </DetailPanelEmptyState>
              )}
            </DetailPanelSectionContent>
          )}
        </DetailPanelSection>
      </DetailPanelBody>
    </DetailPanelShell>
  )
}

DetailPanel.propTypes = {
  members: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string,
    avatar: PropTypes.node,
    color: PropTypes.string,
    name: PropTypes.string,
    meta: PropTypes.string
  })),
  mentions: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string,
    authorColor: PropTypes.string,
    authorName: PropTypes.string,
    onClick: PropTypes.func,
    text: PropTypes.string,
    timestamp: PropTypes.string
  })),
  online: PropTypes.number,
  messageCount: PropTypes.number,
  mobileTopInset: PropTypes.bool
}

DetailPanel.defaultProps = {
  members: [],
  mentions: [],
  online: 0,
  messageCount: 0,
  mobileTopInset: false
}

export default DetailPanel
