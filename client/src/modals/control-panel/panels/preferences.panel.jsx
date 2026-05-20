// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Essential Imports
import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

// Essential Components
import ToggleCard from '../../../components/core-components/toggle-card.component.jsx'
import Button from '../../../components/core-components/button.component.jsx'
import TabSelection from '../../../components/core-components/tab.component.jsx'
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '../../../constants/viewport.constants.js'

const PreferencesContent = styled.section`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  align-items: center;
  overflow-y: auto;
  padding-top: 20px;
  box-sizing: border-box;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    align-items: stretch;
    padding: 14px 14px 32px;
    padding-top: calc(58px + 14px);
    min-height: 0;
  }
`

const PreferencesInner = styled.div`
  min-width: 400px;
  max-width: 500px;

  @media ${MOBILE_VIEWPORT_MEDIA_QUERY} {
    min-width: 0;
    width: min(100%, 500px);
    max-width: 100%;
    margin: 0 auto;
  }
`

const LanguageListWrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`

const LanguageOptionCard = styled.div`
  position: relative;
  min-height: 75px;
  height: 75px;
  width: 100%;
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  overflow: hidden;
  border: 1px solid ${props => props.$available ? props.theme.atmosphericBay : props.theme.ashBay};
  border-radius: 20px;
  background-color: ${props => props.theme.deepSpaceBay};
  box-sizing: border-box;
  opacity: ${props => props.$available ? 1 : 0.45};
`

const LanguageOptionMark = styled.div`
  height: 100%;
  width: 72px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: ${props => props.$available ? props.theme._p_purple : props.theme.textino};
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.5px;
`

const LanguageOptionInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
`

const LanguageOptionName = styled.div`
  font-size: 20px;
  font-weight: 300;
  line-height: 1;
  min-width: 0;
`

const LanguageOptionDescription = styled.div`
  font-size: 12px;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0.3;
`

export default
function AppConfigPanel ({
  tab,
  preferencesState,
  setPreferencesState
}) {
  const theme = useContext(ThemeContext)

  const accessibilityToggles = [
    {
      dbid: 'AppConfig_Accessability_AlwaysUnderlineLinks',
      text: 'Always underline links',
      info: ''
    }
  ]

  const applicationModesToggles = [
    {
      id: 'AppConfig_Modes_DeveloperMode',
      text: 'Developer Mode',
      info: 'Shows additional context options for debugging purposes.'
    },
    {
      id: 'AppConfig_Modes_SuggestionsMode',
      text: 'Suggestions Mode',
      info: 'Shows additional context options for providing application improvement suggestions.'
    },
    {
      id: 'AppConfig_Modes_RsMode',
      text: 'RS mode',
      info: 'When enabled, chat messages can use RS-style prefixes: wave:, scroll:, slide:, glow1–3:, or stack motion + glow (e.g. wave:glow1: ) before a space. Inline and fenced code stay normal.'
    }
  ]
  const languageOptions = [
    {
      code: 'en',
      mark: 'US',
      name: 'English',
      description: 'United States of America localization',
      available: true
    },
    {
      code: 'es',
      mark: 'ES',
      name: 'Spanish',
      description: 'Spanish localization',
      available: false
    },
    {
      code: 'zh',
      mark: 'ZH',
      name: 'Chinese',
      description: 'Chinese localization',
      available: false
    },
    {
      code: 'fr',
      mark: 'FR',
      name: 'French',
      description: 'French localization',
      available: false
    },
    {
      code: 'de',
      mark: 'DE',
      name: 'German',
      description: 'German localization',
      available: false
    },
    {
      code: 'ja',
      mark: 'JA',
      name: 'Japanese',
      description: 'Japanese localization',
      available: false
    }
  ]

  const AppearanceTab = () => {
    return <>
      <section style={{
        margin: 'auto 0',
        height: '100%'
      }}>
        <div style={{ color: theme?.textino, margin: '20px 0 10px 0' }}>
          Toggles
        </div>
        <ToggleCard
          key={'toggle=dark-mode'}
          stateMirror={state => setPreferencesState({ AppConfig_Appearance_Theme: state ? 0 : 1 })}
          initState={preferencesState?.AppConfig_Appearance_Theme === 0}
          text={'Dark Mode'}
          info={'Use the dark PubSub interface theme.'}
        />
        {/* TODO: Reintroduce this in the future in streams view */}
        {/* <ToggleCard
          key={`toggle=theater-mode`}
          stateMirror={state => { setPreferencesState({ AppConfig_Appearance_Theater: state }) }}
          initState={preferencesState['AppConfig_Appearance_Theater']}
          text={'Toggle Theater Visuals'}
          info={'Theater mode blurs foreground content into the background, mimicking light on a wall.'}
        /> */}
      </section>
    </>
  }

  const AccessibilityTab = () => (
    <>
      {/* Accessibility Toggles */}
      <section style={{ marginBottom: 50 }}>
        <div style={{ color: theme?.textino, marginBottom: 10, fontSize: 18 }}>
          Accessibility Toggles
        </div>
        {
          accessibilityToggles.map((selection) => (
            <ToggleCard
              key={selection.dbid}
              stateMirror={state => setPreferencesState({ [`${selection.dbid}`]: state })}
              initState={preferencesState[`${selection.dbid}`]}
              text={selection.text}
              info={selection.info}
            />
          ))
        }
      </section>
    </>
  )

  const LanguageTab = () => {
    return (
      <>
        {/* Select a Language */}
        <section style={{ marginBottom: 50 }}>
          <div style={{ color: theme?.textino, marginBottom: 10, fontSize: 18 }}>
            Select a Language
          </div>
          <LanguageListWrap>
            {languageOptions.map(language => {
              const isSelected = language.available && (!preferencesState?.AppConfig_Language || preferencesState?.AppConfig_Language === language.code)

              return (
                <LanguageOptionCard
                  key={language.code}
                  theme={theme}
                  $available={language.available}
                >
                  <LanguageOptionMark
                    theme={theme}
                    $available={language.available}
                  >
                    {language.mark}
                  </LanguageOptionMark>
                  <LanguageOptionInfo>
                    <LanguageOptionName>{language.name}</LanguageOptionName>
                    <LanguageOptionDescription>{language.description}</LanguageOptionDescription>
                  </LanguageOptionInfo>
                  <Button
                    backgroundColor={theme.deepSpaceBay}
                    borderStyle={'solid'}
                    borderColor={language.available ? theme._p_purple : theme.ashBay}
                    disabled={!language.available || isSelected}
                    onClick={_ => setPreferencesState({ ...preferencesState, AppConfig_Language: language.code })}
                    text={language.available ? isSelected ? 'Selected' : 'Select' : 'Coming Soon'}
                    sx={{
                      width: '110px',
                      marginRight: '15px',
                      button: {
                        margin: 0,
                        borderRadius: 10,
                        fontSize: 13,
                        opacity: language.available ? 1 : 0.65
                      }
                    }}
                  />
                </LanguageOptionCard>
              )
            })}
          </LanguageListWrap>
        </section>
      </>
    )
  }

  const ModesTab = () => (<>
    {/* Differnet Application Modes */}
    <section>
      <div style={{ color: theme?.textino, marginBottom: 10, fontSize: 18 }}>
        Application Modes
      </div>
      {
        applicationModesToggles.map((selection) => (
          <ToggleCard
            key={selection.id}
            stateMirror={state => { setPreferencesState({ [`${selection.id}`]: state }) }}
            initState={preferencesState[`${selection.id}`]}
            text={selection.text}
            info={selection.info}
          />
        ))
      }
    </section>
  </>)

  const SearchTab = () => (<>
    <section>
      <div style={{ color: theme?.textino, fontSize: 18 }}>
        Search Mode
      </div>
      <div style={{ color: theme?.textino, fontSize: 13, opacity: 0.3 }}>
        (Ranking Bias)
      </div>
      <div style={{ marginTop: 2 }}>Current: {preferencesState?.AppConfig_Search_Bias}</div>
      <TabSelection
        tabs={['Balanced', 'Fresh', 'Exploratory']}
        initTab={preferencesState?.AppConfig_Search_Bias}
        stateMirror={newState => setPreferencesState({ AppConfig_Search_Bias: newState })}
      />
      <div style={{ marginBottom: 20 }}/>

      <div style={{ color: theme?.textino, fontSize: 18 }}>
        Type Preference
      </div>
      <div style={{ color: theme?.textino, fontSize: 13, opacity: 0.3 }}>
        (Hard filter)
      </div>
      <div style={{ marginTop: 2 }}>Current: {preferencesState?.AppConfig_Search_Type}</div>
      <TabSelection
        tabs={['All', 'Group', 'Stream']}
        initTab={preferencesState?.AppConfig_Search_Type}
        stateMirror={newState => setPreferencesState({ AppConfig_Search_Type: newState })}
      />
      <div style={{ marginBottom: 20 }}/>

      <div style={{ color: theme?.textino, fontSize: 18 }}>
        NSFW Content
      </div>
      <div style={{ color: theme?.textino, fontSize: 13, opacity: 0.3 }}>
        (Hard filter)
      </div>
      <div style={{ marginTop: 2 }}>Current: {preferencesState?.AppConfig_Search_NSFW}</div>
      <TabSelection
        tabs={['None', 'Mixed', 'All']}
        initTab={preferencesState?.AppConfig_Search_NSFW}
        stateMirror={newState => setPreferencesState({ AppConfig_Search_NSFW: newState })}
      />
      <div style={{ marginBottom: 20 }}/>

      <div style={{ color: theme?.textino, fontSize: 18 }}>
        Access Level
      </div>
      <div style={{ color: theme?.textino, fontSize: 13, opacity: 0.3 }}>
        (Hard filter)
      </div>
      <div style={{ marginTop: 2 }}>Current: {preferencesState?.AppConfig_Search_Access}</div>
      <TabSelection
        tabs={['All', 'Available']}
        initTab={preferencesState?.AppConfig_Search_Access}
        stateMirror={newState => setPreferencesState({ AppConfig_Search_Access: newState })}
      />
      <div style={{ marginBottom: 20 }}/>

      <div style={{ color: theme?.textino, fontSize: 18 }}>
        Pay Per View (PPV)
      </div>
      <div style={{ color: theme?.textino, fontSize: 13, opacity: 0.3 }}>
        (Hard filter)
      </div>
      <div style={{ marginTop: 2 }}>Current: {preferencesState?.AppConfig_Search_PPV}</div>
      <TabSelection
        tabs={['None', 'Mixed', 'All']}
        initTab={preferencesState?.AppConfig_Search_PPV}
        stateMirror={newState => setPreferencesState({ AppConfig_Search_PPV: newState })}
      />
      <div style={{ marginBottom: 20 }}/>
    </section>
  </>)

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      height: '100%',
      width: '100%'
    }}>
      <PreferencesContent>
        <PreferencesInner>
          {(() => {
            switch (tab) {
            case 'appearance': return AppearanceTab()
            case 'accessability': return AccessibilityTab()
            case 'modes': return ModesTab()
            case 'language': return LanguageTab()
            case 'search': return SearchTab()
            }
          })()}
        </PreferencesInner>
      </PreferencesContent>
    </div>
  )
}

AppConfigPanel.displayName = 'Application Configuration Panel'
AppConfigPanel.propTypes = {
  tab: PropTypes.string,

  preferencesState: PropTypes.obj,
  setPreferencesState: PropTypes.func
}
AppConfigPanel.defaultProps = {
  preferencesState: undefined,
  setPreferencesState: () => {}
}
