// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Essential Imports
import React, { useContext } from 'react'
import { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

// Views
import TabSection from './tab-section.panel.jsx'

// Essential Components
import ToggleCard from '../../../components/core-components/toggle-card.component.jsx'
import DotColorPicker from '../../../components/core-components/dot-colorpicker.component.jsx'
import LangSelection from '../../../components/core-components/lang_selection.component.jsx'
import TabSelection from '../../../components/core-components/tab.component.jsx'

export default
function AppConfigPanel ({
  tab, setTab,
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
    }
  ]

  const AppearanceTab = () => {
    return <>
      <section style={{
        margin: 'auto 0',
        height: '100%'
      }}>
        <div style={{ color: theme?.textino }}>
          App Theme
        </div>
        <DotColorPicker
          initSelection={preferencesState?.AppConfig_Appearance_Theme ? 1 : 0}
          colorTuples={[
            ['#1e1f24', '#1e1f24'],
            ['#ffffff', '#ffffff']
          ]}
          colorWheelEnabled={false}
          sx={{
            gridTemplateColumns: '1fr 1fr !important',
            button: { borderRadius: '0 !important' }
          }}
          stateMirror={state => setPreferencesState({ AppConfig_Appearance_Theme: state[0] === '#1e1f24' ? 0 : 1 })}
        />

        <div style={{ color: theme?.textino, margin: '20px 0 10px 0' }}>
          Toggles
        </div>
        <ToggleCard
          key={`toggle=theater-mode`}
          stateMirror={state => { setPreferencesState({ AppConfig_Appearance_Theater: state }) }}
          initState={preferencesState['AppConfig_Appearance_Theater']}
          text={'Toggle Theater Visuals'}
          info={'Theater mode blurs foreground content into the background, mimicking light on a wall.'}
        />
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
          <LangSelection {...{ preferencesState, setPreferencesState }}/>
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
        tabs={['All', 'Chat', 'Stream']}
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
      width: '100%',
      display: 'grid',
      gridTemplateRows: 'auto 1fr'
    }}>
      <TabSection
        tabs={[
          { text: 'Appearance', selection: 'appearance' },
          { text: 'Search', selection: 'search' },
          { text: 'Accessibility', selection: 'accessability' },
          { text: 'Modes', selection: 'modes' },
          { text: 'Language', selection: 'language' }
        ]}
        onSelect={setTab}
        header={'Account'}
        subHeader={'Preferences'}
        initSelection={'appearance'}
      />
      <section style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        alignItems: 'center',
        overflowY: 'scroll',
        paddingTop: 20
      }}>
        <div style={{
          minWidth: 400,
          maxWidth: 500
        }}>
          {(() => {
            switch (tab) {
            case 'appearance': return AppearanceTab()
            case 'accessability': return AccessibilityTab()
            case 'modes': return ModesTab()
            case 'language': return LanguageTab()
            case 'search': return SearchTab()
            }
          })()}
        </div>
      </section>
    </div>
  )
}

AppConfigPanel.displayName = 'Application Configuration Panel'
AppConfigPanel.propTypes = {
  tab: PropTypes.string,
  setTab: PropTypes.func,

  preferencesState: PropTypes.obj,
  setPreferencesState: PropTypes.func
}
AppConfigPanel.defaultProps = {
  preferencesState: undefined,
  setPreferencesState: () => {}
}
