// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useEffect, useMemo, useState } from 'react'
import styled from 'styled-components'
import PropTypes from 'prop-types'
import Button from './button.component.jsx'
import CloseIcon from '../../assets/svgs/add.svg?react'
import MicIcon from '../../assets/svgs/mic.svg?react'
import SpeakerIcon from '../../assets/svgs/headphones.svg?react'

const AudioTrayBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: none;
  overflow-y: auto;
  padding: 0;
`

const AudioTrayShell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
`

const MasterVolumeColumn = styled.div`
  width: 100%;
  padding: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
  box-sizing: border-box;
  background-color: ${props => props?.theme?.deepSpaceBay};
  border: 1px solid ${props => props?.theme?.textino + '18'};
  border-radius: 12px;
`

const AudioTrackItem = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 32px;
  gap: 8px;
  align-items: stretch;
  width: 100%;
`

const AudioTrackRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px;
  border-radius: 12px;
  background-color: ${props => props?.theme?.deepSpaceBay};
  border: 1px solid ${props => props?.theme?.textino + '18'};
`

const AudioTrackControlRow = styled.div`
  display: block;
  width: 100%;
`

const AudioTrackRemoveButton = styled.button`
  position: relative;
  width: 32px;
  height: 100%;
  min-height: 70px;
  margin: 0;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 10px;
  border: 1px solid ${props => props?.theme?.textino + '22'};
  background-color: rgba(0, 0, 0, 0.28);
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, opacity 140ms ease;

  &::before {
    content: 'Remove Input';
    position: absolute;
    right: calc(100% + 8px);
    top: 50%;
    transform: translateY(-50%);
    width: max-content;
    max-width: 120px;
    padding: 6px 8px;
    border-radius: 8px;
    background-color: rgba(0, 0, 0, 0.84);
    color: ${props => props?.theme?.textino};
    font-size: 10px;
    font-weight: 560;
    line-height: 1;
    opacity: 0;
    pointer-events: none;
    transition: opacity 140ms ease;
    white-space: nowrap;
  }

  svg {
    width: 9px;
    height: 9px;
    fill: ${props => props?.theme?.textino};
    transform: rotate(45deg);
    opacity: 0.72;
  }

  &:hover {
    background-color: rgba(255, 255, 255, 0.08);
    border-color: ${props => props?.theme?.textino + '38'};

    &::before {
      opacity: 1;
    }
  }
`

const VolumeLeverFrame = styled.div`
  position: relative;
  width: 100%;
  min-width: 90px;
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr);
  grid-template-rows: 24px 14px;
  align-items: center;
  gap: 2px 8px;
  box-sizing: border-box;
`

const VolumeDbLabel = styled.div`
  grid-row: 1;
  grid-column: 1;
  justify-self: end;
  color: ${props => props?.theme?.textino};
  opacity: 0.48;
  font-size: 9px;
  font-weight: 650;
  letter-spacing: 0.02em;
  white-space: nowrap;
`

const StereoMeterStack = styled.div`
  position: relative;
  grid-row: 1;
  grid-column: 2;
  height: 24px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
`

const StereoMeterLane = styled.div`
  position: relative;
  height: 8px;
  overflow: hidden;
  border-radius: 0;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: #020306;
  box-shadow:
    inset 0 1px 2px rgba(0, 0, 0, 0.86),
    0 1px 0 rgba(255, 255, 255, 0.05);

  &::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: ${props => props.$level || '0%'};
    border-radius: 0;
    background: linear-gradient(90deg, #38d466, #85f04c);
    box-shadow: 0 0 8px rgba(56, 212, 102, 0.45);
  }
`

const VolumePercentScale = styled.div`
  grid-row: 2;
  grid-column: 2;
  position: relative;
  padding: 0 2px;
  color: ${props => props?.theme?.textino};
  opacity: 0.38;
  font-size: 8px;
  font-weight: 650;
  line-height: 1;
  pointer-events: none;
`

const VolumePercentMark = styled.span`
  position: absolute;
  left: ${props => props.$left || '0%'};
  transform: translateX(-50%);

  &:first-child {
    transform: translateX(0);
  }

  &:last-child {
    transform: translateX(-100%);
  }
`

const HorizontalVolumeLever = styled.input.attrs({ type: 'range' })`
  --volume-level: 100%;

  position: absolute;
  inset: 0;
  width: 100%;
  height: 24px;
  margin: 0;
  padding: 0;
  appearance: none;
  -webkit-appearance: none;
  background: transparent;
  cursor: ew-resize;

  &:focus {
    outline: none;
  }

  &:focus-visible::-webkit-slider-runnable-track {
    border-color: ${props => props?.theme?._p_purple || props?.theme?.textino};
  }

  &:focus-visible::-moz-range-track {
    border-color: ${props => props?.theme?._p_purple || props?.theme?.textino};
  }

  &::-webkit-slider-runnable-track {
    width: 100%;
    height: 24px;
    border: none;
    background: transparent;
  }

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 5px;
    height: 24px;
    margin-top: 0;
    border: 1px solid rgba(255, 255, 255, 0.72);
    border-radius: 0;
    background: linear-gradient(145deg, #eef0f4, #a7acb5);
    box-shadow:
      0 1px 4px rgba(0, 0, 0, 0.62),
      0 0 0 1px rgba(0, 0, 0, 0.18);
  }

  &::-moz-range-track {
    width: 100%;
    height: 24px;
    border: none;
    background: transparent;
  }

  &::-moz-range-progress {
    height: 24px;
    background: transparent;
  }

  &::-moz-range-thumb {
    width: 5px;
    height: 24px;
    border: 1px solid rgba(255, 255, 255, 0.72);
    border-radius: 0;
    background: linear-gradient(145deg, #eef0f4, #a7acb5);
    box-shadow:
      0 1px 4px rgba(0, 0, 0, 0.62),
      0 0 0 1px rgba(0, 0, 0, 0.18);
  }
`

const AudioTrackTile = styled.div`
  position: relative;
  min-height: 22px;
  width: 100%;
  padding: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  color: ${props => props?.theme?.textino};
  background-color: transparent;
  border: none;
  font-size: 10px;
  text-align: left;
`

const AudioTrackLabel = styled.div`
  width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  opacity: 0.68;
`

const TRACK_GAIN_MAX = 1.2

const isAudioOutput = assignment => assignment?.kind === 'audiooutput'
const clampVolume = (value, max = 1) => Math.max(0, Math.min(max, Number(value) || 0))
const volumePercent = value => `${Math.round(clampVolume(value) * 100)}%`
const volumePositionPercent = (value, max = 1) => `${Math.round((clampVolume(value, max) / max) * 100)}%`
const volumeDbLabel = value => {
  const volume = clampVolume(value, TRACK_GAIN_MAX)
  if (volume <= 0) return '-inf dB'
  return `${Math.round(20 * Math.log10(volume))} dB`
}
const getVolumeScaleLabels = max => {
  const labels = [0, 25, 50, 75, 100]
  if (max > 1) labels.push(Math.round(max * 100))
  return labels
}
const getAudioStreams = (streams, streamGains = {}) => {
  if (!streams) return []
  if (streams?.getAudioTracks) {
    return streams.getAudioTracks().some(track => track.readyState === 'live')
      ? [{ stream: streams, gain: 1 }]
      : []
  }
  const streamEntries = Array.isArray(streams)
    ? streams.map((stream, i) => [i, stream])
    : Object.entries(streams)
  return streamEntries
    .filter(([, stream]) => stream?.getAudioTracks?.().some(track => track.readyState === 'live'))
    .map(([key, stream]) => ({ stream, gain: clampVolume(streamGains[key] ?? 1, TRACK_GAIN_MAX) }))
}

const getAnalyserLevel = (analyser, dataArray) => {
  analyser.getByteTimeDomainData(dataArray)
  const rms = Math.sqrt(
    dataArray.reduce((sum, value) => {
      const sample = (value - 128) / 128
      return sum + sample * sample
    }, 0) / dataArray.length
  )
  return clampVolume(rms * 3.8)
}

const useAudioMeter = (streams, streamGains) => {
  const audioStreams = useMemo(() => getAudioStreams(streams, streamGains), [streams, streamGains])
  const [meter, setMeter] = useState({ left: 0, right: 0 })

  useEffect(() => {
    if (!audioStreams.length || typeof window === 'undefined') {
      setMeter({ left: 0, right: 0 })
      return undefined
    }

    const AudioContextCtor = window.AudioContext || window.webkitAudioContext
    if (!AudioContextCtor) return undefined

    let frameId = null
    let disposed = false
    const context = new AudioContextCtor()
    const nodes = []
    const previous = { left: 0, right: 0 }

    context.resume?.().catch(() => {})

    audioStreams.forEach(({ stream, gain }) => {
      try {
        const source = context.createMediaStreamSource(stream)
        const splitter = context.createChannelSplitter(2)
        const left = context.createAnalyser()
        const right = context.createAnalyser()
        left.fftSize = 512
        right.fftSize = 512
        source.connect(splitter)
        splitter.connect(left, 0)
        splitter.connect(right, 1)
        nodes.push({
          source,
          splitter,
          left,
          right,
          gain,
          leftData: new Uint8Array(left.fftSize),
          rightData: new Uint8Array(right.fftSize)
        })
      } catch {}
    })

    const tick = () => {
      if (disposed) return

      const peak = nodes.reduce((acc, node) => {
        const left = getAnalyserLevel(node.left, node.leftData) * node.gain
        const right = getAnalyserLevel(node.right, node.rightData) * node.gain
        return {
          left: Math.max(acc.left, left),
          right: Math.max(acc.right, right || left)
        }
      }, { left: 0, right: 0 })

      previous.left = previous.left * 0.62 + peak.left * 0.38
      previous.right = previous.right * 0.62 + peak.right * 0.38
      setMeter({ left: previous.left, right: previous.right })
      frameId = window.requestAnimationFrame(tick)
    }

    tick()

    return () => {
      disposed = true
      if (frameId) window.cancelAnimationFrame(frameId)
      nodes.forEach(({ source, splitter, left, right }) => {
        try { source.disconnect() } catch {}
        try { splitter.disconnect() } catch {}
        try { left.disconnect() } catch {}
        try { right.disconnect() } catch {}
      })
      context.close?.().catch(() => {})
    }
  }, [audioStreams])

  return meter
}

const VolumeLeverControl = ({
  theme,
  value,
  ariaLabel,
  title,
  onChange,
  onClick,
  onPointerDown,
  streams,
  streamGains,
  max = 1,
  meterLeft = 0,
  meterRight = 0
}) => {
  const liveMeter = useAudioMeter(streams, streamGains)
  const gain = clampVolume(value, max)
  const leftLevel = Math.max(meterLeft, liveMeter.left * gain)
  const rightLevel = Math.max(meterRight, liveMeter.right * gain)
  const scaleLabels = getVolumeScaleLabels(max)

  return (
    <VolumeLeverFrame>
      <VolumeDbLabel theme={theme}>{volumeDbLabel(value)}</VolumeDbLabel>
      <StereoMeterStack>
        <StereoMeterLane $level={volumePercent(leftLevel)}/>
        <StereoMeterLane $level={volumePercent(rightLevel)}/>
        <HorizontalVolumeLever
          theme={theme}
          min='0'
          max={String(max)}
          step='0.01'
          value={value}
          aria-label={ariaLabel}
          title={title}
          style={{ '--volume-level': volumePositionPercent(value, max) }}
          onClick={onClick}
          onPointerDown={onPointerDown}
          onChange={e => onChange(clampVolume(e.target.value, max))}
        />
      </StereoMeterStack>
      <VolumePercentScale theme={theme}>
        {scaleLabels.map(label => (
          <VolumePercentMark key={label} $left={`${(label / (max * 100)) * 100}%`}>
            {label}%
          </VolumePercentMark>
        ))}
      </VolumePercentScale>
    </VolumeLeverFrame>
  )
}
VolumeLeverControl.propTypes = {
  theme: PropTypes.object,
  value: PropTypes.number,
  ariaLabel: PropTypes.string,
  title: PropTypes.string,
  onChange: PropTypes.func,
  onClick: PropTypes.func,
  onPointerDown: PropTypes.func,
  streams: PropTypes.oneOfType([PropTypes.object, PropTypes.array]),
  streamGains: PropTypes.object,
  max: PropTypes.number,
  meterLeft: PropTypes.number,
  meterRight: PropTypes.number
}

export default function AudioSelector ({
  theme,
  assignments = {},
  audioStreams = {},
  masterStreams = {},
  masterVolume = 1,
  trackVolumes = {},
  onAdd,
  onRemove,
  onMasterVolumeChange,
  onTrackVolumeChange
}) {
  const entries = Object.entries(assignments)
  const masterMeterStreams = Object.keys(audioStreams || {}).length ? audioStreams : masterStreams

  return (
    <AudioTrayShell>
      <MasterVolumeColumn theme={theme}>
        <div style={{ color: theme.textino, fontSize: 11, fontWeight: 650, width: 72 }}>Master</div>
        <VolumeLeverControl
          theme={theme}
          value={masterVolume}
          ariaLabel='Master audio volume'
          title='Master volume'
          streams={masterMeterStreams}
          streamGains={trackVolumes}
          onChange={onMasterVolumeChange}
        />
      </MasterVolumeColumn>

      <AudioTrayBody theme={theme}>
        {entries.map(([tag, assignment]) => {
          const Icon = isAudioOutput(assignment) ? SpeakerIcon : MicIcon
          return (
            <AudioTrackItem key={tag}>
              <AudioTrackRow theme={theme}>
                <AudioTrackControlRow>
                  <VolumeLeverControl
                    theme={theme}
                    value={trackVolumes[tag] ?? 1}
                    ariaLabel={`${assignment?.label || tag} volume`}
                    title='Track volume'
                    streams={audioStreams[tag]}
                    max={TRACK_GAIN_MAX}
                    onClick={e => e.stopPropagation()}
                    onPointerDown={e => e.stopPropagation()}
                    onChange={value => onTrackVolumeChange(tag, value)}
                  />
                </AudioTrackControlRow>

                <AudioTrackTile theme={theme}>
                  <Icon style={{ height: 14, width: 14, fill: theme.textino, opacity: 0.72 }}/>
                  <AudioTrackLabel>{assignment?.label || tag}</AudioTrackLabel>
                </AudioTrackTile>
              </AudioTrackRow>
              <AudioTrackRemoveButton
                type='button'
                theme={theme}
                data-no-drag
                title='Remove Input'
                aria-label={`Remove ${assignment?.label || tag}`}
                onClick={(e) => {
                  e?.stopPropagation?.()
                  onRemove(tag)
                }}
              >
                <CloseIcon/>
              </AudioTrackRemoveButton>
            </AudioTrackItem>
          )
        })}

        <Button
          height={'50px'}
          width={'100%'}
          margin={0}
          padding={0}
          backgroundColor={theme.deepSpaceBay}
          borderColor={theme.textino + '20'}
          contents={<div style={{ fontSize: 13, color: theme.textino }}>Add Audio Track</div>}
          tooltipContents={'Add Audio Track'}
          onClick={onAdd}
          sx={{ margin: 0, padding: 0 }}
        />
      </AudioTrayBody>
    </AudioTrayShell>
  )
}

AudioSelector.propTypes = {
  theme: PropTypes.object,
  assignments: PropTypes.object,
  audioStreams: PropTypes.object,
  masterStreams: PropTypes.object,
  masterVolume: PropTypes.number,
  trackVolumes: PropTypes.object,
  onAdd: PropTypes.func,
  onRemove: PropTypes.func,
  onMasterVolumeChange: PropTypes.func,
  onTrackVolumeChange: PropTypes.func
}
