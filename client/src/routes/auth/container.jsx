// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Container
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, { useEffect, useRef } from 'react'
import { useNavigate, Outlet, useLocation } from 'react-router-dom'
import styled from 'styled-components'
import * as THREE from 'three'

import Button from '../../components/core-components/button.component.jsx'

import PubSubEmblem from '../../assets/svgs/logo/pubsub-solid.svg?react'

const WEBGL_MAX_PIXEL_RATIO = 1.35
const vertexShader = `
  varying vec2 vUv;
  void main() {
    gl_Position = vec4(position, 1.0);
    vUv = uv;
  }
`

const fragmentShader = `
  precision highp float;
  uniform vec2 u_resolution;
  uniform float u_time;
  varying vec2 vUv;

  vec3 orb(vec2 uv, vec2 pos, float radius, vec3 color) {
    float dist = length(uv - pos);
    float glow = smoothstep(radius, 0.0, dist);
    glow = pow(glow, 1.5);
    return color * glow;
  }

  float relativeLuminance(vec3 color) {
    return dot(color, vec3(0.2126, 0.7152, 0.0722));
  }

  vec3 keepTextSafe(vec3 color) {
    color = 1.0 - exp(-color * 0.92);

    float brightness = relativeLuminance(color);
    if (brightness > 0.48) {
      color *= 0.48 / brightness;
    }

    float peak = max(max(color.r, color.g), color.b);
    if (peak > 0.82) {
      color *= 0.82 / peak;
    }

    return color;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / u_resolution.y;
    float t = u_time * 0.25;

    vec2 p = uv;
    for (float i = 1.0; i < 4.0; i++) {
      vec2 newP = p;
      newP.x += 0.25 / i * sin(i * p.y * 3.0 + t * 1.5) + 0.1 * cos(t);
      newP.y += 0.25 / i * cos(i * p.x * 3.0 + t * 1.2) - 0.1 * sin(t);
      p = newP;
    }

    vec3 finalColor = vec3(0.0);
    finalColor += orb(p, vec2(sin(t * 0.5) * 0.4, cos(t * 0.3) * 0.3), 0.8, vec3(0.2, 0.1, 1.0));
    finalColor += orb(p, vec2(cos(t * 0.6) * 0.5, sin(t * 0.4) * 0.4), 0.7, vec3(0.9, 0.1, 0.5));
    finalColor += orb(p, vec2(sin(t * 0.7 + 2.0) * 0.3, cos(t * 0.8) * 0.5), 0.6, vec3(0.1, 0.9, 0.8));
    finalColor += orb(p, vec2(cos(t * 0.4 + 1.0) * 0.6, sin(t * 0.6 + 3.0) * 0.4), 0.7, vec3(0.9, 0.4, 0.0));
    finalColor += orb(p, vec2(sin(t * 0.9) * 0.5, cos(t * 1.1) * 0.6), 0.5, vec3(0.5, 0.0, 0.9));

    float screenY = gl_FragCoord.y / u_resolution.y;
    float fadeStart = 0.52 + 0.02 * sin(uv.x * 6.0 + t * 0.7);
    float fadeEnd = 0.70 + 0.03 * sin(uv.x * 5.0 + t * 0.9 + 1.2);
    float verticalMask = 1.0 - smoothstep(fadeStart, fadeEnd, screenY);

    finalColor = pow(finalColor, vec3(1.4));
    finalColor *= verticalMask;
    finalColor = keepTextSafe(finalColor);

    gl_FragColor = vec4(finalColor, 1.0);
  }
`

const AccountPortalContainer = styled.div`
  height:          100vh;
  width:           100vw;
  position:        relative;
  display:         flex;
  justify-content: ${({ $split }) => $split ? 'flex-start' : 'center'};
  align-items:     ${({ $split }) => $split ? 'stretch' : 'center'};
`

const ShaderLayer = styled.div`
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;

  canvas {
    width: 100%;
    height: 100%;
    filter: saturate(1.08);
  }
`

const Wrapper = styled.div`
  position: absolute;
  left: 3px;
  top: 7px;
  fill: white;
  color: white;
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-width: 320px;
  max-width: 1200px;
  padding: 0 20px;
  z-index: 1;
  
  & > ul {
    display: flex;
    align-items: center;
    list-style: none;
    padding: 0;
    margin: 0;
    
    & > li {
      margin: auto 0;
      float:   left;
      padding: 0 6px;
      font-size: 14px;
      
      & > a {
        &:hover {
          cursor: pointer;
          filter: brightness(0.8);
        }
        &:active {
          filter: brightness(0.6);
        }
        all: unset;
      }
    }
  }
`

const OutletFrame = styled.div`
  position: relative;
  z-index: 1;
`

const LoginSplitLeftPane = styled.div`
  position: relative;
  width: 65%;
  min-width: 0;
  display: flex;
  justify-content: center;
  align-items: center;
  background: #000;

  @media (max-width: 980px) {
    width: 100%;
  }
`

const LoginSplitRightPane = styled.div`
  position: relative;
  width: 35%;
  min-width: 220px;
  overflow: hidden;

  @media (max-width: 980px) {
    display: none;
  }
`

export default
function AccountPortal () {
  const shaderRef = useRef(null)
  const navigate = useNavigate()
  const location = useLocation()
  const isSplitAuthLayout =
    location.pathname === '/login' ||
    location.pathname.startsWith('/login/') ||
    location.pathname === '/register' ||
    location.pathname.startsWith('/register/')

  useEffect(() => {
    const container = shaderRef.current
    if (!container) return undefined

    const camera = new THREE.Camera()
    camera.position.z = 1

    const scene = new THREE.Scene()
    const geometry = new THREE.PlaneGeometry(2, 2)
    const uniforms = {
      u_time: { value: 1.0 },
      u_resolution: { value: new THREE.Vector2() }
    }

    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
    scene.add(new THREE.Mesh(geometry, material))

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, WEBGL_MAX_PIXEL_RATIO))
    renderer.domElement.style.pointerEvents = 'none'
    container.appendChild(renderer.domElement)

    const timeSeed = Math.random() * 1000
    const renderFrame = () => {
      uniforms.u_time.value = timeSeed
      renderer.render(scene, camera)
    }

    const onResize = () => {
      const width = container.clientWidth || window.innerWidth
      const height = container.clientHeight || window.innerHeight
      renderer.setSize(width, height, false)
      uniforms.u_resolution.value.set(renderer.domElement.width, renderer.domElement.height)
      renderFrame()
    }

    onResize()
    window.addEventListener('resize', onResize)

    return () => {
      window.removeEventListener('resize', onResize)
      renderer.dispose()
      geometry.dispose()
      material.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [isSplitAuthLayout])

  return (
    <AccountPortalContainer
      $split={isSplitAuthLayout}
      style={{ backgroundColor: '#000' }}
    >
      {isSplitAuthLayout
        ? (
          <>
            <LoginSplitLeftPane>
              <Wrapper>
                <Button
                  onClick={() => {
                    navigate('/')
                  }}
                  contents={<>
                    <PubSubEmblem style={{ fill: 'white', height: 25 }}/>
                  </>}
                  sx={{
                    height: 30,
                    width: 'auto',
                    '& > button': {
                      backgroundColor: 'rgba(0,0,0,0)',
                      borderStyle: 'none'
                    }
                  }}
                />
              </Wrapper>

              <OutletFrame>
                <Outlet/>
              </OutletFrame>
            </LoginSplitLeftPane>

            <LoginSplitRightPane>
              <ShaderLayer ref={shaderRef} />
            </LoginSplitRightPane>
          </>
        )
        : (
          <>
            <ShaderLayer ref={shaderRef} />

            <Wrapper>
              <Button
                onClick={() => {
                  navigate('/')
                }}
                contents={<>
                  <PubSubEmblem style={{ fill: 'white', height: 25 }}/>
                </>}
                sx={{
                  height: 30,
                  width: 'auto',
                  '& > button': {
                    backgroundColor: 'rgba(0,0,0,0)',
                    borderStyle: 'none'
                  }
                }}
              />
            </Wrapper>

            <OutletFrame>
              <Outlet/>
            </OutletFrame>
          </>
        )}

    </AccountPortalContainer>
  )
}
