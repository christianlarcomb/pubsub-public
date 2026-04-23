// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext, useState } from 'react'
import PropTypes from 'prop-types'
import styled, { ThemeContext } from 'styled-components'

import Button from '../core-components/button.component.jsx'
import ImageSelector from '../core-components/imageselector.component.jsx'
import { useEffect } from 'react'
import { buildApiOrigin } from '../../scripts/buildServiceUrl.js'

const DotImageSelectorContainer = styled.div`
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  grid-auto-rows: 55px;
  place-items: center;
  gap: 7px;
  margin: 10px 0;
  ${props => props.sx}
`

const CDN_URI = buildApiOrigin('cdn')

export default function DotImageSelector ({
  images = [], 
  modes = {}, 
  stateMirror = () => {},
  imgLimit,
  hideDefaults,
  sx
}) {
  const theme = useContext(ThemeContext)

  // keep old single-select behavior by default
  const [selIdx, setSelIdx] = useState(-1)
  const [selMany, setSelMany] = useState([]) // array of indices
  const [limited, setLimited] = useState(images.slice(0, modes.upload ? imgLimit - 1 : imgLimit))

  const onClick = (i) => {
    if (modes.multi) {
      const exists = selMany.includes(i)
      let next = selMany
      if (exists) {
        if (!modes.unselect) return
        next = selMany.filter(x => x !== i)
      } else {
        next = [...selMany, i]
      }
      setSelMany(next)
      stateMirror(next.map(j => limited[j]))
    } else {
      if (selIdx === i && modes.unselect) {
        setSelIdx(-1)
        stateMirror(null)
      } else {
        setSelIdx(i)
        stateMirror(limited[i])
      }
    }
  }

  const isSelected = (i) => (modes.multi ? selMany.includes(i) : selIdx === i)

  useEffect(() => {
    Promise.all(
      images.map(async img => 
        new Promise(resolve => {
          const i = new Image()
          i.onload = () => resolve(img)
          i.onerror = () => resolve(null)
          i.src = CDN_URI + img
        })
      )
    ).then(valids => {
      const validImageSet = hideDefaults ? valids.filter(Boolean).filter(img=>!img.includes('/profile_default'))  : valids.filter(Boolean)
      setLimited(validImageSet) // only keep ones that responded ok
    })
  }, [images])

  return (
    <DotImageSelectorContainer sx={sx}>
      {modes.upload && (
        <ImageSelector
          stateMirror={blobSet => blobSet?.length > 0 && stateMirror(blobSet[0])}
          sx={{
            height: '100%',
            width: '100%',
            borderRadius: 0,
            backgroundColor: theme.ashBay,
            '& > div': {
              height: 'calc(100% - 4px)',
              width: 'calc(100% - 4px)',
              borderRadius: 0,
              backgroundColor: theme.ashBay,
              borderWidth: 2,
              '& > svg': { height: '17px !important' }
            }
          }}
        />
      )}

      {limited.map((image, i) => (
        <Button
          key={i}
          onClick={() => onClick(i)}
          aria-pressed={isSelected(i)}
          contents={
            <div style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              overflow: 'hidden'
            }}>
              <img
                src={CDN_URI + image}
                alt={`default profile image ${i + 1}`}
                style={{ minHeight: '100%', minWidth: '100%', objectFit: 'cover' }}
              />
            </div>
          }
          sx={{
            overflow: 'hidden',
            height: '100%',
            width: '100%',
            '& > button': {
              height: 'auto',
              width: 'auto',
              overflow: 'hidden',
              margin: 0,
              padding: 0,
              borderRadius: 0,
              borderStyle: 'solid',
              borderWidth: '2px',
              borderColor: isSelected(i) ? theme._p_green : theme._p_gray
            }
          }}
        />
      ))}

      {limited.length === 0 && (<div style={{ fontSize: 10, opacity: 0.5 }}>No images avail.</div>)}
    </DotImageSelectorContainer>
  )
}

DotImageSelector.propTypes = {
  state: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  stateMirror: PropTypes.func,
  images: PropTypes.arrayOf(PropTypes.string),
  modes: PropTypes.shape({
    upload: PropTypes.bool,
    multi: PropTypes.bool,
    unselect: PropTypes.bool
  }),
  imgLimit: PropTypes.number,
  hideDefaults: PropTypes.bool,
  sx: PropTypes.object
}

DotImageSelector.defaultProps = {
  state: 0,
  stateMirror: () => {},
  images: [
    '/profile_defaults/primary/0.25x@astronaught.png',
    '/profile_defaults/primary/0.25x@chameleon.png'
  ],
  imgLimit: 15,
  hideDefaults: false,
  modes: { upload: false, multi: false, unselect: false },
  sx: {}
}
