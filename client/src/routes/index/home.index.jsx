// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

/**
 * @name Home
 *
 * @returns {Element} React Component
 *
 * @author Christian C. Larcomb
 */

import React, {
  useContext, useState, useEffect,
  useRef, useMemo
} from 'react'

import styled, { ThemeContext } from 'styled-components'
import * as THREE from 'three'
import Button from '../../components/core-components/button.component.jsx'
import Marquee from '../../components/core-components/marquee.component.jsx'
import { emitModalPushEvent } from '../../components/event-components/index.jsx'

// icons
import AppLogo from '../../assets/svgs/logo/pubsub-solid.svg?react'
import InfoSVG from '../../assets/svgs/info.svg?react'
import CodeSnippetSVG from '../../assets/svgs/code-snippet.svg?react'
import InfoSvg from '../../assets/svgs/form.svg?react'
const InfoSvgStyled = styled(InfoSvg)`
  height: 15px;
  width: 15px;
  fill: rgb(147 103 215);
`

import Carousel from '../../components/core-components/carousel.component.jsx'

// Shaders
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

  // Simple hash for pseudo-random values
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  // 3D wave function - represents content popularity over time
  float waves(vec3 p) {
    float d = sin(p.x * 1.5 + u_time * 0.3 + 1.2) * cos(p.z * 1.3 + u_time * 0.15);
    d += sin(p.z * 2.8 - u_time * 0.25 + 3.7) * cos(p.x * 2.5 - u_time * 0.18 + 2.1) * 0.5;
    d += sin((p.x + p.z) * 5.5 + u_time * 0.35 + 5.3) * cos((p.x - p.z) * 4.8 + u_time * 0.22) * 0.25;
    return p.y - d * 1.2;
  }

  // Get wave height at position (for peak detection)
  float waveHeight(vec3 p) {
    float d = sin(p.x * 1.5 + u_time * 0.3 + 1.2) * cos(p.z * 1.3 + u_time * 0.15);
    d += sin(p.z * 2.8 - u_time * 0.25 + 3.7) * cos(p.x * 2.5 - u_time * 0.18 + 2.1) * 0.5;
    d += sin((p.x + p.z) * 5.5 + u_time * 0.35 + 5.3) * cos((p.x - p.z) * 4.8 + u_time * 0.22) * 0.25;
    return d * 1.2;
  }

  // Ray marching
  float march(vec3 ro, vec3 rd) {
    float t = 0.0;
    for(int i = 0; i < 80; i++) {
      vec3 p = ro + rd * t;
      float d = waves(p);
      if(abs(d) < 0.01 || t > 20.0) break;
      t += d * 0.3;
    }
    return t;
  }

  // Check if we're at a content card (rectangle at peak)
  float contentCard(vec3 p) {
    vec2 gridPos = floor(p.xz * 2.0); // Grid position
    float h = hash(gridPos);
    
    // Only show cards at peaks (when wave height is high)
    float height = waveHeight(p);
    if(height < 0.5) return 0.0;
    
    // Card position in grid cell
    vec2 cellPos = fract(p.xz * 2.0) - 0.5;
    float cardWidth = 0.15 + h * 0.1; // Varied card sizes
    float cardHeight = 0.2 + h * 0.15;
    
    // Rectangle
    if(abs(cellPos.x) < cardWidth && abs(cellPos.y) < cardHeight) {
      return 0.8 + h * 0.2; // Brightness based on "popularity"
    }
    return 0.0;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - u_resolution * 0.5) / u_resolution.y;
    
    // Camera setup
    vec3 ro = vec3(0.0, 3.5, u_time * 0.1);
    vec3 rd = normalize(vec3(uv, -1.2));
    
    // March the ray
    float t = march(ro, rd);
    vec3 p = ro + rd * t;
    
    // Check for content cards
    float card = contentCard(p);
    
    // Enhanced lighting with stronger contrast
    float fog = 1.0 - exp(-t * 0.1);
    float pattern = sin(p.x * 2.0) * cos(p.z * 2.0);
    float brightness = (1.0 - fog) * (0.7 + pattern * 0.5);
    
    // Base wave color (dark gray)
    vec3 color = vec3(brightness);
    color = color * 0.15 + 0.03;
    
    // Add purple cards at peaks
    if(card > 0.0) {
      vec3 purple = vec3(0.4, 0.2, 0.6) * card;
      color = mix(color, purple, 0.8);
    }
    
    gl_FragColor = vec4(color, 1.0);
  }
`

const IndexBody = styled.div`
  overflow: hidden;
  margin:   0;
  padding:  0;
  height:   100%;
  width:    100%;

  -webkit-touch-callout: none;
  -webkit-user-select:   none;
  -khtml-user-select:    none;
  -moz-user-select:      none;
  -ms-user-select:       none;
  user-select:           none;
`

const CenterControls = styled.div`
  width: 100%;
  height: 100%;
  
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;

  text-align: center;

  position: absolute;
`

const Article = styled.div`
  position: relative;
  margin-bottom: 5px; /* visual gap */
  height: 125px;
  width: 200px;
  background-color: ${props => props.theme.deepSpaceBay + 'D0'};
  backdrop-filter: blur(50px);
  display: flex;
  align-items: center;
  justify-content: start;

  &:hover {
    cursor: pointer;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 100%;
      background: linear-gradient(to right, rgba(160, 87, 237, 0.5), rgba(0,0,0,0));
      pointer-events: none;
      z-index: 10;
    }
  }
  
  &::after {
    content: '';
    position: absolute;
    left: 0; right: 0;
    bottom: -5px;
    height: 3px;
    background: ${props => props.theme._p_purple};
    pointer-events: none;
  }

  // content type indicator
  & > div:nth-child(1) {
    position: absolute;
    top: 0;
    right: 10px;

    height: 32px;
    width: 27px;

    background-color: ${props => props.theme.textino + 'D0'};

    display: flex;
    justify-content: center;
    align-items: center;
  }

  & > div:nth-child(2) {
    position: relative;
    z-index: 12;
    text-align: left;
    font-size: 18px;
    margin-left: 18px;
    font-weight: 600;
    color: white;
    line-height: 19px;
  }
`

const ArticleModal = styled.div`
  min-height: 400px;
  width: 600px;

  // prevent text highlight
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;

  h3 { margin: 4px 0; }
  h4 { margin: 4px 0; }
  p, ul { margin: 0; margin-bottom: 16px; }

  // title bar
  & > div:nth-child(1) {
    padding: 20px;
    text-align: center;
  }

  // header
  & > div:nth-child(2) {
    font-size: 25px;
    padding: 0 20px;
    margin-bottom: 10px;
  }

  // body
  & > div:nth-child(3) {
    font-size: 16px;
    padding: 0 20px 20px 20px;
    max-height: 60vh;
    overflow: auto;
    display: grid;
    gap: 20px;

    p {
      font-size: 16px;
      opacity: 0.5;
      padding: 4px 0;
      margin: 2px 0;
      margin-left: 25px;
      position: relative;
    }
    
    p:before {
      content: '';
      position: absolute;
      left: -16px;
      bottom: 0;
      width: 3px;
      height: 100%;
      background-color: #8080804b;
    }

    ul {
      margin: 0;
      font-size: 16px;
      opacity: 0.5;
      padding-left: 26px;
    }

    thead {
      text-align: left;
    }

    td:not(:first-of-type) {
      opacity: 0.5;
    }
  }

  p, ul, ol {
    opacity: 0.5;
  }
`

const CreditsModal = styled.div`
  min-height: 400px;
  width: 400px;

  // prevent text highlight
  -webkit-user-select: none;
  -moz-user-select: none;
  -ms-user-select: none;
  user-select: none;

  h3 { margin: 4px 0; }
  h4 { margin: 4px 0; }
  p, ul { margin: 0; margin-bottom: 16px; }

  // title bar
  & > div:nth-child(1) {
    padding: 20px;
    text-align: center;
  }

  // body
  & > div:nth-child(2) {
    font-size: 16px;
    padding: 0 20px 20px 20px;
    max-height: 60vh;
    overflow: auto;
  }

  p, ul, ol {
    opacity: 0.5;
    font-size: 14px;
  }

  a {
    color: #4c94ff;
    opacity: 1;
    text-decoration: none;
    
    &:hover {
      color: #88b8ff;
      text-decoration: underline;
    }
  }
`

export default
function HomePage () {
  const theme = useContext(ThemeContext)
  const shaderRef = useRef(null)
  const articleRef = useRef(null)

  // Initialize Three.js shader
  useEffect(() => {
    const container = shaderRef.current
    if (!container) return

    const clock = new THREE.Clock()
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

    const renderer = new THREE.WebGLRenderer()
    renderer.setPixelRatio(window.devicePixelRatio)
    container.appendChild(renderer.domElement)

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight)
      uniforms.u_resolution.value.set(renderer.domElement.width, renderer.domElement.height)
    }
    onResize()
    window.addEventListener('resize', onResize)

    const animate = () => {
      uniforms.u_time.value = clock.getElapsedTime()
      renderer.render(scene, camera)
      requestAnimationFrame(animate)
    }
    animate()

    return () => {
      window.removeEventListener('resize', onResize)
      container.removeChild(renderer.domElement)
      renderer.dispose()
    }
  }, [])

  // music loader (Web Audio)
  // const music = useWebAudioMusic({loop: true})

  const TIER_META = {
    'tier-1': { label: 'Tier 1', monthlyCost: 2, ratePerWS: 0 },
    'tier-2': { label: 'Tier 2', monthlyCost: 10, ratePerWS: 0.0000148 },
    'tier-3': { label: 'Tier 3', monthlyCost: 20, ratePerWS: 0.0000296 },
    'tier-4': { label: 'Tier 4', monthlyCost: 35, ratePerWS: 0.0000519 },
    'tier-5': { label: 'Tier 5', monthlyCost: 50, ratePerWS: 0.0000741 },
    'tier-6': { label: 'Tier 6', monthlyCost: 100, ratePerWS: 0.000148 }
  }
  function EarningsSimulator() {
    const [tier, setTier] = useState('tier-2')
    const [viewers, setViewers] = useState(25)
    const [watchMins, setWatchMins] = useState(60)

    const { payout, rate, perHour, micros, displayHours } = useMemo(() => {
      const meta = TIER_META[tier]
      const rate = meta.ratePerWS
      const totalWS = viewers * (watchMins * 60)
      const payout = totalWS * rate
      const perHour = rate * 3600
      const micros = Math.round(rate * 1e6)
      const displayHours = (watchMins / 60).toFixed(watchMins >= 60 ? 1 : 0)
      return { payout, rate, perHour, micros, displayHours }
    }, [tier, viewers, watchMins])

    return (
      <div>
        <h4>Estimate Your Earnings</h4>
        <p>Adjust inputs to see hypothetical payouts by tier. Tier 1 has no watch-second allocation.</p>

        <div>
          <label>Access Tier </label>
          <select value={tier} onChange={e => setTier(e.target.value)}>
            {Object.keys(TIER_META).map(k => (
              <option key={k} value={k}>
                {TIER_META[k].label} — ${TIER_META[k].monthlyCost}/mo
              </option>
            ))}
          </select>
        </div>

        <div>
          <label>Avg Concurrent Viewers</label>
          <input
            type='range'
            min='1'
            max='5000'
            step='1'
            value={viewers}
            onChange={e => setViewers(parseInt(e.target.value || '0', 10))}
          />
          <span>{viewers}</span>
        </div>

        <div>
          <label>Avg Watch Time (Hours per Viewer)</label>
          <input
            type='range'
            min='1'
            max='360'
            step='1'
            value={watchMins}
            onChange={e => setWatchMins(parseInt(e.target.value || '0', 10))}
          />
          <span>
            {watchMins < 60 ? `${watchMins}m` : `${displayHours}h`}
          </span>
        </div>

        <div>
          <div><strong>Tier Rate:</strong> {micros} µ$/ws ({rate.toFixed(6)} $/ws)</div>
          <div><strong>≈ $/Viewer-Hour:</strong> {perHour.toFixed(4)}</div>
          <div><strong>Projected Payout:</strong> ${payout.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
        </div>

        <p>
          <div>Notes:</div>
          <ul>
            <li>Actual payouts use verified Watch-Seconds and live tier rates</li>
            <li>Additional pay-out eligible items such as donations and tier-gifts pay out instantly and are not included here</li>
          </ul>
        </p>
      </div>
    )
  }

  const renderClosedBetaModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Closed Beta</div>
      <div>
        <div>
          <h3>Purpose</h3>
          <p>Invite-only phase built to pressure-test all aspects of the system under real-world conditions.</p>
        </div>

        <div>
          <h3>Who We Pick</h3>
          <ul>
            <li>Creators who stream consistently with intent</li>
            <li>Viewers who deliver focused, actionable feedback</li>
            <li>Mission-aligned, good-faith testers who accept NDA and Code of Conduct</li>
            <li>Responsive partners who reply within 24 hours and meet survey cadence</li>
            <li>Clear communicators with repro steps, logs, and environment details</li>
            <li>Device diversity across OS, browsers, and networks with stable bandwidth</li>
            <li>Edge-case explorers who push limits without exploiting systems</li>
            <li>Segment coverage across experience levels to avoid bias</li>
            <li>Prior beta experience preferred; influencer status irrelevant</li>
          </ul>
        </div>

        <div>
          <h3>Why It Matters</h3>
          <ul>
            <li>De-risk launch: load, costs, and payouts verified or blocked</li>
            <li>Harden safety: abuse paths closed before scale</li>
            <li>Clarify policy: edge cases turned into rules</li>
            <li>Prove tools: workflows simplified or removed</li>
            <li>Kill exploits: security and fraud tested under pressure</li>
          </ul>
        </div>

        <div>
          <h3>Requirements</h3>
          <ul>
            <li>Must be 18+</li>
            <li>Must sign and uphold the Non-Disclosure Agreement</li>
            <li>Must verify identity with a government-issued ID or equivalent</li>
            <li>Must maintain a stable internet connection and capable hardware</li>
            <li>Must agree to all PubSub policies, including but not limited to the Terms of Service and the Tester Code of Conduct</li>
            <li>Participation is voluntary and subject to removal for violations</li>
          </ul>
        </div>

        <div>
          <h3>We Exclude</h3>
          <ul>
            <li>Applicants seeking attention over contribution</li>
            <li>NDA breakers, leakers, automation or cheat users</li>
            <li>Harassment, brigading, or policy-hostile behavior</li>
            <li>Any participant engaging in or promoting violations of the law</li>
          </ul>
        </div>
      </div>
    </ArticleModal>
  )
  const renderStreamingModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Built-In Next-Gen Streaming + Tools</div>
      <div>

        <div>
          <h3>It Just Works</h3>
          <p>
            PubSub was built from the creator’s perspective outward. No plug-ins, no third-party setup, no OBS calibration
            Creators stream directly through the platform using built-in layouts, integrated audio, and live control panels that
            keep the process simple, fast, and reliable. Setup takes minutes, not hours — it just works
          </p>
        </div>

        <div>
          <h3>Dynamic Panels</h3>
          <p>
            Creators arrange their streams visually. Drag, drop, resize, or mute participants — all in real time
            Built-in layout templates make professional streams possible without external software
          </p>
          <p>
            In Beta, creators will be able to save layouts as reusable presets, assign co-host panels, apply visual themes,
            and import designs from the upcoming marketplace. Future features include automatic layout styling and
            cross-creator collaboration, all applied live with zero downtime
          </p>
        </div>

        <div>
          <h3>Lower Barrier, Higher Capability</h3>
          <ul>
            <li>No external apps or setup friction</li>
            <li>One-click streaming to PubSub or multi-cast to other platforms</li>
            <li>Instant media compilation and automatic bandwidth optimization</li>
            <li>Preset layout functionality, arriving in Beta, will reduce configuration time and onboarding complexity</li>
            <li>Upcoming: stream themes and designs created by the community through the Orb economy</li>
          </ul>
        </div>

        <div>
          <h3>Adaptive Streaming</h3>
          <p>
            Stream quality scales with viewer Access Tier. Higher tiers unlock enhanced resolution and fidelity while keeping
            platform bandwidth balanced. Adaptive video ensures the best possible experience per viewer, maintaining both quality
            and sustainability
          </p>
        </div>

        <div>
          <h3>Creator Economy Integration</h3>
          <p>
            The streaming suite ties directly into PubSub’s in-house Orb economy. Designers and musicians can create themes,
            borders, and soundtracks that streamers collect and use on-platform. Every purchase supports both creator and artist,
            fueling a self-sustaining creative ecosystem
          </p>
          <p>
            Future updates will allow licensed music playback directly through PubSub — collected via Orbs and distributed to
            rights holders through automated partner systems. This connects visual and audio creativity under one model of fair
            exchange
          </p>
        </div>

        <div>
          <h3>Collaborative Freedom</h3>
          <p>Upcoming Beta feature</p>
          <p>
            Streamers can invite co-hosts or guests and assign them dynamic panels during live sessions
            Each participant maintains control of their stream source, while the host orchestrates layout, audio, and visibility
            without leaving the platform
          </p>
        </div>

        <div>
          <h3>Next-Gen Defined</h3>
          <p>
            Next-Gen means doing right by creators and viewers — removing friction, lowering barriers, and replacing complexity
            with control. Every feature supports human connection and creative freedom. PubSub’s design philosophy is simple:
            the best tools are the ones you never have to fight
          </p>
          <p>
            Built-In Next-Gen Streaming removes setup so fairness and expression stay the focus
          </p>
        </div>

      </div>
    </ArticleModal>
  )
  const renderTransparencyModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Transparency by Design</div>
      <div>

        <div>
          <h3>Scope</h3>
          <p>
            Transparency at PubSub covers product behavior, policy enforcement, and performance reporting
            We disclose how discovery works, how enforcement is applied, and when changes ship without exposing users to harm or enabling abuse
          </p>
        </div>

        <div>
          <h3>Policy Transparency</h3>
          <ul>
            <li>Auto-mod blocks or flags in real time when rules match content</li>
            <li>Reports route to moderators for review with fixed penalty logic tied to priors</li>
            <li>Creators will receive notices on actions taken on their own content with rule references in Beta</li>
            <li>Public case details are not published to protect victims and prevent meta-gaming</li>
          </ul>
        </div>

        <div>
          <h3>Operational Transparency</h3>
          <ul>
            <li>Roadmap and change-log available in-app for signed-in users</li>
            <li>Weekly updates targeted for Mondays during Beta</li>
            <li>Uptime and incident notes summarized in the in-app status area</li>
            <li>Feedback via context menu reports or email at <a href="mailto:support@pubsubllc.com">support@pubsubllc.com</a></li>
          </ul>
        </div>

        <div>
          <h3>Algorithmic Transparency</h3>
          <p>
            Discovery is preference-driven, not popularity-driven
            Search exposes adjustable weights so users can see and choose how results rank
          </p>
          <ul>
            <li>Lexical weights default: username 3, title 2, description 1, meta 0.6, tags 0.5</li>
            <li>Boosts default: freshness half-life 7 days, type multipliers stream 1.15, chat 1.0</li>
            <li>
              NSFW and chatRestricted apply multipliers of 0.85 and 0.9, which reduce their return frequency in mixed-result sets
              when both NSFW and non-NSFW are allowed, non-NSFW appears roughly 15% more often by design
            </li>
            <li>Presets: balanced 7 days, fresh 2 days, exploratory 7 days with NSFW 1.0</li>
            <li>No trending or popularity bias in ranking</li>
          </ul>
        </div>

        <div>
          <h3>Data & Audit</h3>
          <ul>
            <li>Every moderation and policy event is logged with timestamp, actor role, rule id, target ids, outcome, and a unique event id</li>
            <li>Logs contain no personal data and record only operational events such as actions, errors, and warnings</li>
            <li>Access is restricted to authorized systems and staff for diagnostic and audit purposes</li>
            <li>Internal peer review audits a sample of actions for accuracy and abuse detection</li>
            <li>Permanent actions require human verification</li>
            <li>Viewing detailed enforcement events within creator panels is a planned Beta feature</li>
          </ul>
        </div>

        <div>
          <h3>No Shadow Systems</h3>
          <ul>
            <li>No silent throttling or favoritism</li>
            <li>No internal marketing boosts that override user preferences</li>
            <li>No backchannel visibility deals</li>
          </ul>
        </div>

        <div>
          <h3>Cadence</h3>
          <ul>
            <li>Change-log weekly in Beta</li>
            <li>Roadmap review weekly in Beta</li>
            <li>Audit sampling ongoing with summaries posted in-app at a safe level of detail</li>
          </ul>
        </div>

        <div>
          <h3>Principle</h3>
          <p>
            What you see should match how the system behaves
            When we change weights, rules, or operations, we document it where users can find it
          </p>
        </div>

      </div>
    </ArticleModal>
  )
  const renderSafetyModerationFairnessModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Community Safety, Moderation &amp; Fairness</div>
      <div>
        <div>
          <h3>Summary</h3>
          <p>
            Community safety is a foundation of PubSub — ensuring every creator and viewer can connect,
            create, and express freely within an environment protected by transparency, accountability, and trust.
            When we fall short, we commit to rapid correction through evolving safeguards and response systems
            that strengthen the platform over time.
          </p>
        </div>

        <div>
          <h3>Zero-Nonsense Policy</h3>
          <ul>
            <li>Equal enforcement — no favoritism by characteristics, popularity, or connections</li>
            <li>No donor, advertiser, or partner influence in moderation or enforcement decisions</li>
            <li>Violent or sexual misconduct on-stream results in instant, permanent removal</li>
          </ul>
        </div>

        <div>
          <h3>Legal Foundation</h3>
          <p>
            PubSub complies fully with U.S. federal obscenity and child-protection laws.
            Any sexually exploitative, obscene, or illegal material — including nudity, grooming, or child sexual abuse content —
            will be automatically detected, isolated, and reported to the National Center for Missing &amp; Exploited Children (NCMEC)
            and law enforcement. Submission of such material constitutes consent for PubSub to preserve related evidence
            and transfer it to authorities. Attempting to bypass these systems guarantees permanent removal and potential prosecution.
          </p>

          <h4>Applicable U.S. Statutes</h4>
          <ul>
            <li><strong>Miller v. California (1973):</strong> Defines obscenity using a three-part test applied by U.S. courts</li>
            <li><strong>18 U.S.C. §2258A &amp; §1466A:</strong> Mandates reporting of child sexual abuse material and penalizes its creation or possession</li>
            <li><strong>47 U.S.C. §230(c)(2):</strong> Protects platforms acting in good faith to restrict obscene or objectionable content</li>
          </ul>

          <p>
            PubSub operates exclusively within the United States and follows federal and state law.
            Users outside the U.S. access at their own legal risk.
          </p>
        </div>

        <div>
          <h3>Human Moderation</h3>
          <p>
            Moderation combines internal and contracted teams vetted for neutrality.
            Creators can appoint trusted moderators within their own channels under platform policy.
            Appeals escalate to a separate review panel to prevent conflict of interest.
            Rotation schedules and anonymized case assignment mitigate bias and burnout.
            <em>With respect to the platform’s Early Access state, these mechanisms are still being built out and refined.</em>
          </p>
        </div>

        <div>
          <h3>Automated Backbone</h3>
          <ul>
            <li>Detection models monitor live streams, uploads, and chat for illegal or harmful content</li>
            <li>Models are trained internally; no third-party moderation APIs</li>
            <li>Adaptive sensitivity lets creators adjust moderation strictness within safe parameters</li>
            <li>Confirmed violations trigger secure evidence packaging and submission to NCMEC or law enforcement</li>
            <li>Every permanent action is verified by human review</li>
          </ul>
        </div>

        <div>
          <h3>Creator Empowerment</h3>
          <p>
            Creators can configure moderation strictness within safe bounds.
            Analytics on community health, report volume, and chat sentiment are planned features for the upcoming Creator Dashboard during Beta.
            Export or publication of moderation records will be evaluated once logging systems stabilize.
          </p>
        </div>

        <div>
          <h3>Enforcement Model</h3>
          <ul>
            <li>Structured backend evaluates prior violations for consistent tiered actions</li>
            <li>Moderation staff confirm context but do not manually set ban durations</li>
            <li>Immediate permanent bans apply to CSAM, sexual exploitation, or comparable severe offenses</li>
            <li>All enforcement records retain cryptographic hashes and metadata as required by law</li>
            <li>Stored data is encrypted and disclosed only through lawful process</li>
          </ul>
        </div>

        <div>
          <h3>NSFW Filtering</h3>
          <ul>
            <li>All accounts default to non-NSFW mode; flagged content appears only when enabled in preferences</li>
            <li>Filtering occurs server-side, preventing circumvention via client modification</li>
            <li>Flagging arises from creator self-designation or automated moderation tagging</li>
          </ul>
        </div>

        <div>
          <h3>Human-Oriented Systems</h3>
          <p>
            PubSub is a platform built for humans. Artificial engagement, automated personas, or AI-generated streams used for
            audience manipulation are strictly prohibited. The purpose of PubSub is to connect real creators and communities
            through authentic interaction.
          </p>
          <ul>
            <li>AI-generated or synthetic streams used to simulate human content will result in permanent removal</li>
            <li>Automation tools may be used only for moderation assistance or accessibility within approved limits</li>
            <li>PubSub evaluates authenticity through behavioral consistency and declared metadata, not subjective judgment</li>
          </ul>
          <p>
            We exist to amplify human creativity — not to replace it. PubSub is for people who show up as themselves.
          </p>
        </div>

        <div>
          <h3>Community Feedback</h3>
          <ul>
            <li>Users can report issues via in-app context menus or by emailing <a href="mailto:support@pubsubllc.com">support@pubsubllc.com</a></li>
            <li>Responsible disclosure and vulnerability reporting programs are planned for later development phases</li>
            <li>Public communications on major updates or corrective actions may be shared in Beta via official news or blog panels</li>
          </ul>
        </div>

        <div>
          <h3>Comparative Standards</h3>
          <table>
            <thead>
              <tr>
                <th>Platform</th>
                <th>Adult / Sexual Policy</th>
                <th>Enforcement Transparency</th>
                <th>Law-Enforcement Integration</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Twitch</td>
                <td>Partial nudity allowed (contextual)</td>
                <td>Public guidelines; mixed enforcement</td>
                <td>Reports via NCMEC when applicable</td>
              </tr>
              <tr>
                <td>YouTube</td>
                <td>Educational exceptions allowed</td>
                <td>High automation + appeal system</td>
                <td>U.S. law compliance for CSAM</td>
              </tr>
              <tr>
                <td>X (Twitter)</td>
                <td>Pornographic content permitted if labeled NSFW</td>
                <td>Inconsistent user enforcement</td>
                <td>Limited clarity</td>
              </tr>
              <tr>
                <td>Kick</td>
                <td>Adult content broadly tolerated</td>
                <td>Minimal disclosure</td>
                <td>Unclear reporting practices</td>
              </tr>
              <tr>
                <td>PubSub</td>
                <td>Zero nudity / sexual content; no exceptions</td>
                <td>Public guidelines + structured backend; unbiased</td>
                <td>Immediate packaging &amp; NCMEC reporting</td>
              </tr>
            </tbody>
          </table>
        </div>


      </div>
    </ArticleModal>
  )
  const renderCreatorSupportModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Creator Support | Monetization</div>
      <div>
        <div>
          <h3>Creator-First Economics</h3>
          <p>No ads, no brand gatekeeping, no algorithm chasing — earnings powered by Watch-Seconds and Orbs.</p>
        </div>

        <div>
          <h4>What are Watch-Seconds?</h4>
          <p>Watch-seconds, watch-minutes, watch-hours - all units of measurement of how many seconds/minutes/hours an individual viewer has watched of your content.</p>
        </div>

        <div>
          <h3>Monetization That Scales With You</h3>
          <ul>
            <li>Tier 1 → Tier 6 define access, not status</li>
            <li>Higher access tiers multiply Watch-Seconds value — premium viewers earn you more</li>
            <li>Watch-Seconds = value; audience time directly funds creators</li>
            <li>Visible splits on every transaction; no hidden cuts</li>
          </ul>
        </div>

        <div>
          <h3>Orbs Economy</h3>
          <ul>
            <li>One currency for tips, gifts, boosts, subscriptions</li>
            <li>Open conversion math — no predatory bundles</li>
            <li>Creator ledger transparency and export</li>
          </ul>
        </div>

        <div>
          <h3>Earnings Simulator</h3>
          <EarningsSimulator />
        </div>

        <div>
          <h3>The Goal</h3>
          <p>Make low-to-mid creators financially sustainable. The top will rise — the base will finally thrive.</p>
        </div>
      </div>
    </ArticleModal>
  )
  const renderMissionModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Mission</div>
      <div>
        <div>
          <h3>Purpose</h3>
          <p>
            PubSub was created to break the cycle of exploitation that defines modern streaming.
            Platforms built on ads, investors, and algorithmic control compromise integrity through bias and dependence.
            PubSub operates without outside influence — no investors, no advertisers, and no sponsors shaping direction.
            This independence ensures that every decision made is free of third-party pressure and rooted in fairness, safety, and user trust.
            With no strings attached, we can focus entirely on improving the systems that make streaming more human, fluid, and enjoyable.
            Our goal is to remain a pure independent — transparent, fair, and unshakably honest in how the platform evolves.
          </p>
        </div>

        <div>
          <h3>Next-Gen Streaming</h3>
          <p>
            Next-Gen means integration, not complication.
            Streaming, chat, podcasts, and community tools function together by design — no plug-ins, no ads, no external dependencies.
            Every tool on PubSub is engineered for simplicity, efficiency, and creative control, making setup and production effortless.
          </p>
        </div>

        <div>
          <h3>Fairness by Design</h3>
          <p>
            Fairness is structural, not promotional.
            Watch-Seconds and Orbs form a transparent economy where every second watched funds creators directly.
            80% of all earnings flow back to creators, unaffected by sponsorship bias or algorithmic manipulation.
            Access tiers control stream fidelity, moderation tools, and viewer experience while maintaining platform sustainability.
          </p>
        </div>

        <div>
          <h3>Safety & Moderation</h3>
          <p>
            Safety is enforced through automation, consistency, and documented rules — not personal bias.
            Automated moderation filters, verified reporting, and system-level enforcement ensure users can connect freely without harm.
            Child safety and legal compliance are built directly into the infrastructure through real-time detection and mandated reporting.
          </p>
        </div>

        <div>
          <h3>Transparency & Accountability</h3>
          <p>
            PubSub exposes how discovery, moderation, and economics work.
            Search algorithms, moderation systems, and financial logic are documented, measurable, and reviewable.
            There are no shadow systems, no silent throttling, and no hidden multipliers — what users see reflects exactly how the system behaves.
          </p>
        </div>

        <div>
          <h3>Integrity Over Growth</h3>
          <p>
            PubSub will not scale at the expense of quality or ethics.
            We release deliberately — feature by feature — verifying performance, fairness, and safety before expanding scope.
            Speed matters, but integrity defines longevity, and stability defines trust.
          </p>
        </div>

        <div>
          <h3>Human Platform</h3>
          <p>
            PubSub is a platform for people, not engagement traps.
            AI-generated content used to simulate creators or farm interaction will not be tolerated.
            Authenticity is mandatory — every connection, every stream, every conversation must originate from a real human presence.
          </p>
        </div>

        <div>
          <h3>The Future</h3>
          <p>
            Beta builds foundation and tests stability.
            Launch expands creator tools, marketplace integration, and transparency systems.
            Launch scales globally with a proven, sustainable model that rewards creativity, truth, and accountability.
            The mission continues beyond launch — constant iteration, constant refinement, no compromises.
          </p>
        </div>

        <div>
          <h3>Principle</h3>
          <p>
            PubSub builds, proves, and improves — openly.
            Progress is visible, fairness measurable, and safety auditable.
            That is the mission.
          </p>
        </div>

      </div>
    </ArticleModal>
  )
  const renderSwitchFromTwitchModal = (
    <ArticleModal>
      <div>Article</div>
      <div>Switch From Twitch</div>
      <div>

        <div>
          <h3>The Divide</h3>
          <p>
            The old streaming world runs on compromise — ads, favoritism, and investor-driven control.
            PubSub does not.
            This isn’t a competitor to Twitch or YouTube; it’s the correction to what they became.
            We’re not chasing their audience or their systems.
            We’re building a new one — from first principles — where creators control the experience, and the platform exists to serve them, not the other way around.
          </p>
        </div>

        <div>
          <h3>Why the Old Model Fails</h3>
          <p>
            Ad networks dictate design.
            Algorithms manipulate visibility.
            Investors pressure platforms to trade fairness for profit.
            Creators become content farms, communities become revenue funnels, and innovation slows under corporate weight.
            Every system that once enabled creativity now monetizes attention instead.
          </p>
        </div>

        <div>
          <h3>What PubSub Offers Instead</h3>
          <p>
            A transparent, ad-free, bias-free ecosystem.
            Every second watched directly funds creators through Watch-Seconds and Orbs.
            80% of revenue returns to creators, and all moderation, discovery, and payout logic is open for review.
            There are no sponsorship deals shaping visibility and no hidden weighting systems altering reach.
            PubSub is the first platform designed around fairness, safety, and transparency — not brand image.
          </p>
        </div>

        <div>
          <h3>No Half Measures</h3>
          <p>
            This is not for fence-sitters or nostalgia loyalists.
            If you believe in ad revenue, favoritism, and algorithmic manipulation, stay where you are.
            PubSub is for those ready to build the future — one without bias, one that holds itself accountable, one that demands integrity from everyone who uses it.
          </p>
        </div>

        <div>
          <h3>For the Builders</h3>
          <p>
            If you’re a creator without a home, start here.
            If you’re tired of opaque systems, exploitative contracts, or inconsistent enforcement, build here.
            Bring your community, or start fresh — your effort earns value instantly through transparency, not approval.
            Every viewer, every second, every action counts.
          </p>
        </div>

        <div>
          <h3>One More Thing…</h3>
          <p>
            PubSub isn’t just fair — it’s unified.
            Streaming, chat, and podcasting exist as one seamless system built from the ground up for creators.
            No OBS, no plug-ins, no setup friction.
            You stream, design, and manage everything inside a single environment that simply works.
            The result isn’t louder — it’s cleaner, faster, and built with intention.
            This is what happens when technology serves creativity instead of complicating it.
          </p>
        </div>

        <div>
          <h3>Principle</h3>
          <p>
            We’re not here to compete; we’re here to replace.
            You’re either building the future or defending the past.
            Choose accordingly.
          </p>
        </div>

      </div>
    </ArticleModal>
  )
  const renderCreditsModal = (
    <CreditsModal>
      <div>Credits</div>
      <div>
        <h2>Organizations</h2>
        <h3>PubSub Global Inc.</h3>
        <p style={{ marginBottom: 2 }}>Public-Benefit Non-profit Corporation</p>
        <p style={{ marginBottom: 2 }}>Intellectual Property Owner</p>
        <p>Team Members:</p>
        <ul>
          <li>Christian C. Larcomb - Founding Director</li>
          <li>Stephanie Do - Director</li>
          <li>Consider joining our team! <a href="mailto:team@pubsubglobalinc.com">team@pubsubglobalinc.com</a></li>
        </ul>
        <h3>PubSub LLC.</h3>
        <p style={{ marginBottom: 2 }}>Limited Liability Corporation</p>
        <p style={{ marginBottom: 2 }}>Daily Operating Company</p>
        <p>Team Members:</p>
        <ul>
          <li>Christian C. Larcomb - President/CEO</li>
          <li>Consider joining our team! <a href="mailto:team@pubsubllc.com">team@pubsubllc.com</a></li>
        </ul>

        <h2>Efforts</h2>

        <h3>Core Platform & Services</h3>
        <ul>
          <li>Christian C. Larcomb - Stream Tools</li>
          <li>Christian C. Larcomb - Chat, Podcast, Streaming Services</li>
          <li>Christian C. Larcomb - Moderation Tools</li>
          <li>Christian C. Larcomb - Automated Moderation Pipelines</li>
        </ul>

        <h3>Security & Data</h3>
        <ul>
          <li>Christian C. Larcomb - Database Modeling & Security</li>
          <li>Christian C. Larcomb - Cryptography</li>
          <li>Christian C. Larcomb - Security</li>
          <li>Christian C. Larcomb - Session/Device Management</li>
          <li>Christian C. Larcomb - Secure Browsing (SSL/TLS) Management</li>
        </ul>

        <h3>Infrastructure & DevOps</h3>
        <ul>
          <li>Christian C. Larcomb - Networking</li>
          <li>Christian C. Larcomb - Containerized Services</li>
          <li>Christian C. Larcomb - Automation</li>
          <li>Christian C. Larcomb - Archiving/Storage</li>
          <li>Christian C. Larcomb - Content Delivery Network</li>
        </ul>

        <h3>Frontend & Design</h3>
        <ul>
          <li>Christian C. Larcomb - React | Design & User Experience</li>
          <li>Christian C. Larcomb - Vector Graphics</li>
          <li>Christian C. Larcomb - Image Assets</li>
        </ul>

        <h3>Architecture & Systems</h3>
        <ul>
          <li>Christian C. Larcomb - Algorithm Design</li>
          <li>Christian C. Larcomb - Search-Engine Design & Transparency</li>
          <li>Christian C. Larcomb - State Management Hooks/Tools</li>
        </ul>

        <h3>Business & Growth</h3>
        <ul>
          <li>Christian C. Larcomb - Marketing</li>
          <li>Christian C. Larcomb - SEO</li>
          <li>Christian C. Larcomb - Payment Processing</li>
        </ul>
      </div>
    </CreditsModal>
  )

  return (
    <IndexBody theme={theme}>
      {/* Info Panels */}
      <CenterControls
        style={{
          justifyContent: 'space-between',
          height: 'calc(100% - 25px)',
          zIndex: 10,
        }}
      >
        <div style={{ height: 80 }}/>
        <div style={{ marginTop: 30 + 125 }}>
          <AppLogo style={{ fill: '#fff', height: 45 }}/>
          <div style={{ fontSize: 21, color: '#fff', marginTop: 10, opacity: 0.8 }}>pubsub™ — stream &amp; chat — for the world</div>
        </div>
        <div style={{ marginBottom: 30 }} ref={articleRef}>
          <div style={{ fontSize: 22, color: theme.textino, textAlign: 'left', marginBottom: 4, opacity: 0.8, marginLeft: 50 }}>
            Getting Started
          </div>
          <Carousel
            gap={5}
            visible={4}
          >
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderClosedBetaModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Closed Beta</div>
            </Article>
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderSwitchFromTwitchModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Switch From Twitch</div>
            </Article>
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderStreamingModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Built-in<br/>Next-Gen<br/>Streaming<br/>+ Tools</div>
            </Article>
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderTransparencyModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Transparency by<br/>Design</div>
            </Article>
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderSafetyModerationFairnessModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Community Safety, Moderation &amp; Fairness</div>
            </Article>
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderCreatorSupportModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Creator Support:<br/>Monitization</div>
            </Article>
            <Article
              theme={theme}
              onClick={_=>emitModalPushEvent(renderMissionModal)}
            >
              <div><InfoSvgStyled/></div>
              <div>Mission</div>
            </Article>
          </Carousel>
        </div>
      </CenterControls>

      {/* Controls Container */}
      <div
        style={{
          height: 25,
          width: 'calc(100% - 20px)',
          bottom: 0,
          left: 0,
          position: 'absolute',
          display: 'grid',
          gridTemplateColumns: 'auto 1fr auto',
          backgroundColor: 'rgba(0, 0, 0, 0)',
          backdropFilter: 'blur(50px)',
          padding: '0 10px',
          gap: 30,
          zIndex: 10
        }}
      >
        {/* Media Manager */}
        <div style={{ display: 'flex', gap: 5 }}>
          {/* Credits */}
          <Button
            margin={0}
            padding={0}
            height={'25px'}
            width={'25px'}
            tooltipContents={'Show Credits'}
            onClick={_=>emitModalPushEvent(renderCreditsModal)}
            backgroundColor={theme.deepSpaceBay + '10'}
            borderStyle={'none'}
            contents={<InfoSVG style={{ fill: theme.textino, height: 16 }}/>}
          />
          {/* Source Code */}
          <Button
            margin={0}
            padding={0}
            height={'25px'}
            width={'25px'}
            tooltipContents={'View Source Code'}
            onClick={_=>window.open(process.env.REACT_APP_PROJECT_SOURCE_CODE_URL, '_blank')}
            backgroundColor={theme.deepSpaceBay + '10'}
            borderStyle={'none'}
            contents={<CodeSnippetSVG style={{ fill: theme.textino, height: 16 }}/>}
          />
        </div>

        {/* Strolling Text */}
        <div style={{ color: theme.textino, minWidth: 0 }}>
          <Marquee speedMs={70000} gap={1000}>
            <span style={{ marginRight: 200 }}>Welcome to PubSub™!</span>
            <span style={{ marginRight: 200 }}>PubSub™ is currently early access (beta) and invite only.</span>
            <span style={{ marginRight: 200 }}>Interested in joining/testing? Click the &apos;Get Access&apos; tab above!</span>
            <span style={{ marginRight: 200 }}>Let us know how you like the platform!</span>
          </Marquee>
        </div>

        {/* Duh */}
        <div style={{ fontSize: 12, color: theme.textino, margin: 'auto 0' }}>Copyright © 2022-2026 PubSub Global Inc. All rights reserved.</div>
      </div>

      {/* Shader Background */}
      <div
        ref={shaderRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          zIndex: 0
        }}
      />
    </IndexBody>
  )
}
