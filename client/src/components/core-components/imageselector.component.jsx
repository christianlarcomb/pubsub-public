// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Image_Selector
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, {
  useEffect,
  useState,
  useRef,
  useContext
} from 'react'
import { useDropzone } from 'react-dropzone'
import styled, { ThemeContext } from 'styled-components'
import PropTypes from 'prop-types'
import Addition from '../../assets/svgs/add.svg?react'
import ErrorSVG from '../../assets/svgs/error.notify.svg?react'
import { emitNotificationEvent } from '../event-components/index.jsx'

const ImageContainer = styled.div`
  display:          flex;
  overflow:         hidden;
  justify-content:  center;
  align-items:      center;
  position:         relative;
  height:           ${props => props.height};
  width:            ${props => props.width};
  margin:           ${props => props.margin};
  background-color: ${props => props.containerColor};
  border-radius:    ${props => props.borderRadius};
  cursor:           pointer;
  z-index:          2;

  & > div { border-radius: ${props => props.borderRadius}; }

  ${props => props.sx}
`

const ImageSelectorStyle = styled.div`
  height:           calc(100% - 10px);
  width:            calc(100% - 10px);
  
  display:          flex;
  background-color: ${props => props.areaColor};

  border-style:     dashed;
  border-color:     ${props => props.borderColor};

  text-align:       center;

  justify-content: center;
  align-items:     center;

  overflow:        hidden;

  transition: transform 0.5s ease-in-out;
  
  &:hover {
    filter: brightness(${props => props.brightness});
  }
  
  &:active {
    filter: brightness(${props => props.brightness - 0.2});
  }
`

const ImagePreviewer = styled(ImageSelectorStyle)`

  min-width:    0;
  border-style: none;

  &:hover {
    opacity: 0.6;
  }

  & > img {
    display: block;
    width:   auto;
    height:  100%;
  }
`

export default
function ImageSelector (props) {
  const [files, setFiles] = useState([])
  const textRef = useRef()
  const theme = useContext(ThemeContext)

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragAccept,
    isDragReject
  } = useDropzone({
    accept: {
      'image/jpeg': ['.jpeg', '.jpg'],
      'image/png': ['.png'],
      'image/webp': ['.webp'],
      'image/gif': ['.gif']
    },
    maxFiles: 3,
    maxSize: 10000000,
    onDropAccepted: acceptedFiles => {
      const filesToSet = acceptedFiles.map(file => Object.assign(file, { preview: URL.createObjectURL(file) }))
      setFiles(filesToSet)
      props.stateMirror(filesToSet)
    },
    onDropRejected: res => {
      let resMessage
      switch (res[0]?.errors[0]?.code)
      {
      case 'file-too-large':    resMessage = 'Image provided is too large in file-size!'; break;
      case 'file-invalid-type': resMessage = 'Unsupported file type provided.';           break;
      }
      emitNotificationEvent('Error', resMessage, <ErrorSVG style={{ fill: theme.textino }}/>, 'red')
    }
  })

  useEffect(() => {
    return () => files.forEach(file => URL.revokeObjectURL(file?.preview))
  }, [])

  const renderImage = () => {
    return (
      <ImagePreviewer>
        <div>
          <img
            src ={files[0]?.preview}
            style ={files[0]?.img}
            alt ="Post Image"
          />
        </div>
      </ImagePreviewer>
    )
  }

  const renderImageEditor = () => {
    if (files !== undefined && files.length > 0 && props?.imagePreview) {
      return (
        <ImagePreviewer
          onClick={() => {
            /* Revoking files url for memory leak prevention */
            files.forEach(file => URL.revokeObjectURL(file?.preview))
            setFiles(undefined)
          }}
        >
          <img
            src={files[0]?.preview}
            style={files[0]?.img}
            alt="User Image"
          />
        </ImagePreviewer>
      )
    }

    return (
      <ImageSelectorStyle
        sx={props.sx}
        borderColor ={props.borderColor}
        areaColor ={props.areaColor}
        iconColor ={props.iconColor}
        textColor ={props.textColor}
        {...getRootProps({ className: 'dropzone' })}
        brightness ={props.brightness}
      >
        <input {...getInputProps()}/>
        <div ref={textRef}>
          {(() => {
            if (isDragActive && isDragAccept) {
              return "Drag and Drop Here"
            } else if (isDragActive && isDragReject) {
              return "Unsupported File Type"
            } else {
              return <Addition style={{ height: 20, fill: props.iconColor }}/>
            }
          })()}
        </div>

      </ImageSelectorStyle>
    )
  }

  return (
    <ImageContainer
      containerColor={props.containerColor}

      width={props.width}
      height={props.height}

      margin={props.margin}
      marginTop={props.marginTop}
      marginRight={props.marginRight}
      marginBottom={props.marginBottom}
      marginLeft={props.marginLeft}

      padding={props.padding}
      paddingTop={props.paddingTop}
      paddingRight={props.paddingRight}
      paddingBottom={props.paddingBottom}
      paddingLeft={props.paddingLeft}

      borderRadius={props.borderRadius}
      borderStyle={props.borderStyle}

      sx={props.sx}
    >
      { props.enabled ? renderImageEditor() : renderImage() }
    </ImageContainer>
  )
}

ImageSelector.displayName = 'Image Selector & Container'
ImageSelector.propTypes = {
  /* State Pass Up */
  stateMirror: PropTypes.func,
  enabled: PropTypes.bool,
  initFiles: PropTypes.arrayOf(PropTypes.object),
  /* Operation Configuration */
  maxFileCount: PropTypes.number,
  /* Styling Configuration */
  containerColor: PropTypes.string,
  borderColor: PropTypes.string,
  areaColor: PropTypes.string,
  iconColor: PropTypes.string,
  textColor: PropTypes.string,

  width: PropTypes.string,
  height: PropTypes.string,

  margin: PropTypes.string,
  marginTop: PropTypes.number,
  marginRight: PropTypes.number,
  marginBottom: PropTypes.number,
  marginLeft: PropTypes.number,

  padding: PropTypes.string,
  paddingTop: PropTypes.number,
  paddingRight: PropTypes.number,
  paddingBottom: PropTypes.number,
  paddingLeft: PropTypes.number,

  borderRadius: PropTypes.string,
  borderStyle: PropTypes.string,
  borderWidth: PropTypes.number,

  brightness: PropTypes.number,

  imagePreview: PropTypes.bool,

  sx: PropTypes.object
}
ImageSelector.defaultProps = {
  /* State Pass Up */
  stateMirror: () => {},
  enabled: true,
  initFiles: undefined,
  /* Operation Configuration */
  maxFileCount: 1,
  /* Styling Configuration */
  containerColor: '#ffffff',
  borderRadius: '100%',
  borderColor: '#7e7e81',
  areaColor: '#b8b8b8',
  iconColor: '#7e7e81',
  textColor: '#121212',
  brightness: 0.9,
  width: '110px',
  height: '110px',
  margin: '0 auto',
  imagePreview: true,
  sx: ''
}
