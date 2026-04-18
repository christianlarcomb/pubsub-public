// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'

import Button from './button.component'

// Flag Imports
// import denmarkFlag from '../../assets/flags/denmark.png'
// import germanyFlag from '../../assets/flags/germany.png'
// import ukFlag from '../../assets/flags/united-kingdom.png'
import usFlag from '../../assets/flags/united-states.png'
// import spainFlag from '../../assets/flags/spain.png'
// import franceFlag from '../../assets/flags/france.png'
// import croatiaFlag from '../../assets/flags/croatia.png'
// import italyFlag from '../../assets/flags/italy.png'
// import lithuaniaFlag from '../../assets/flags/lithuania.png'
// import hungaryFlag from '../../assets/flags/hungary.png'
// import dutchFlag from '../../assets/flags/dutch.png'
// import norwayFlag from '../../assets/flags/norway.png'
// import polandFlag from '../../assets/flags/poland.png'
// import brazilFlag from '../../assets/flags/brazil.png'
// import romaniaFlag from '../../assets/flags/romania.png'
// import finlandFlag from '../../assets/flags/finland.png'
// import swedinFlag from '../../assets/flags/swedin.png'
// import vietnamFlag from '../../assets/flags/vietnam.png'
// import turkeyFlag from '../../assets/flags/turkey.png'
// import czechFlag from '../../assets/flags/czech-republic.png'
// import greeceFlag from '../../assets/flags/greece.png'
// import bulgariaFlag from '../../assets/flags/bulgaria.png'
// import russiaFlag from '../../assets/flags/russia.png'
// import ukraineFlag from '../../assets/flags/ukraine.png'
// import indiaFlag from '../../assets/flags/india.png'
// import thaiFlag from '../../assets/flags/thailand.png'
// import chinaFlag from '../../assets/flags/china.png'
// import japanFlag from '../../assets/flags/japan.png'
// import taiwanFlag from '../../assets/flags/taiwan.png'
// import southKoreaFlag from '../../assets/flags/south-korea.png'
// Flag End

export default
function LangSelection ({ preferencesState, setPreferencesState }) {
  const theme = useContext(ThemeContext)
  const supportedLanguages = [
    // {
    //   symbol: 'TBD',
    //   text: 'Dansk',
    //   translatedText: 'Danish',
    //   logo: denmarkFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Deutsch',
    //   translatedText: 'German',
    //   logo: germanyFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'English, UK',
    //   translatedText: 'English, UK',
    //   logo: ukFlag
    // },
    {
      symbol: 'en',
      text: 'English, US',
      translatedText: 'English, US',
      logo: usFlag
    }//,
    // {
    //   symbol: 'es',
    //   text: 'Español',
    //   translatedText: 'Spanish',
    //   logo: spainFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Françias',
    //   translatedText: 'French',
    //   logo: franceFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Hrvatski',
    //   translatedText: 'Croatian',
    //   logo: croatiaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Italiano',
    //   translatedText: 'Italian',
    //   logo: italyFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Lietuviškai',
    //   translatedText: 'Lithuanian',
    //   logo: lithuaniaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Magyar',
    //   translatedText: 'Hungarian',
    //   logo: hungaryFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Nederlands',
    //   translatedText: 'Dutch',
    //   logo: dutchFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Norsk',
    //   translatedText: 'Norwegian',
    //   logo: norwayFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Polski',
    //   translatedText: 'Polish',
    //   logo: polandFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Português do Brasil',
    //   translatedText: 'Portuguese, Brazilian',
    //   logo: brazilFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Română',
    //   translatedText: 'Romanian, Romania',
    //   logo: romaniaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Suomi',
    //   translatedText: 'Finnish',
    //   logo: finlandFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Svenska',
    //   translatedText: 'Swedish',
    //   logo: swedinFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Tiếng Việt',
    //   translatedText: 'Vietnamese',
    //   logo: vietnamFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Türkçe',
    //   translatedText: 'Turkish',
    //   logo: turkeyFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Čeština',
    //   translatedText: 'Czech',
    //   logo: czechFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Ελληνικά',
    //   translatedText: 'Greek',
    //   logo: greeceFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'български',
    //   translatedText: 'Bulgarian',
    //   logo: bulgariaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Русский',
    //   translatedText: 'Russian',
    //   logo: russiaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'Українська',
    //   translatedText: 'Ukrainian',
    //   logo: ukraineFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'हिंदी',
    //   translatedText: 'Hindi',
    //   logo: indiaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: 'ไทย',
    //   translatedText: 'Thai',
    //   logo: thaiFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: '中文',
    //   translatedText: 'Chinese, China',
    //   logo: chinaFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: '日本語',
    //   translatedText: 'Japanese',
    //   logo: japanFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: '繁體中文',
    //   translatedText: 'Chinese, Taiwan',
    //   logo: taiwanFlag
    // },
    // {
    //   symbol: 'TBD',
    //   text: '한국어',
    //   translatedText: 'Korean',
    //   logo: southKoreaFlag
    // }
  ]
  return (
    <section style={{ marginBottom: 50 }}>
      <div style={{ color: theme?.textino, marginBottom: 10, fontSize: 18 }}>
          Select a Language
      </div>
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr 1fr',
        gap: 15
      }}>
        {supportedLanguages.map((lang, i) => (
          <Button
            key={lang.id + '-' + i}
            contents={
              <div style={{
                display: 'grid',
                gridTemplateRows: '70px auto',
                height: '100%'
              }}>
                <img
                  src={lang.logo}
                  alt={`${lang.id} flag`}
                  style={{
                    height: '100px',
                    margin: '-12px 5px'
                  }}
                />
                <section style={{
                  margin: 'auto 0',
                  padding: '0 4px'
                }}>
                  <div style={{
                    fontSize: 14
                  }}>{lang.translatedText}</div>
                  <div style={{
                    fontSize: 12,
                    opacity: 0.5
                  }}>{lang.text}</div>
                </section>
              </div>
            }
            onClick={() => setPreferencesState({ ...preferencesState, AppConfig_Language: lang.symbol })}
            sx={{
              display: 'block',
              '& > button': {
                color: theme?.textino,
                borderRadius: '0px',
                backgroundColor: theme.atmosphericBay,
                borderColor: lang.symbol === preferencesState.AppConfig_Language ? theme._p_green : theme.ashBay,
                borderWidth: '2px',
                display: 'block',
                height: '125px',
                padding: 0,
                overflow: 'hidden'
              }
            }}
          />
        ))}
      </div>
    </section>
  )
}

LangSelection.displayName = 'Language Selection Panel'
LangSelection.propTypes = {
  preferencesState: PropTypes.obj,
  setPreferencesState: PropTypes.func
}
LangSelection.defaultProps = {
  preferencesState: undefined,
  setPreferencesState: () => {}
}
