// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import React, { useContext } from 'react'
import styled, { ThemeContext } from 'styled-components'

const TextContainer = styled.div`
  height: calc(100% - 80px);
  width: 100%;
  color: ${props => props?.theme?.textino};
  padding-top: 80px;

  display: grid;
  place-items: center;
`

const TextBlock = styled.div`
  display: flex;
  flex-direction: column;
  width: 525px;
  height: auto;
  font-size: 18px;
  gap: 20px;
  margin: 0 auto;
  padding: 40px 0;

  p { margin: 0; }

  & > div {
    position: relative;
  }

  & > div > p:nth-child(1) { margin-bottom: 4px; }

  & > div > p:nth-child(2) {
    font-size: 16px;
    opacity: 0.5;
    padding: 4px 0;
    margin: 2px 0;
    margin-left: 25px;
    position: relative;
  }
  
  & > div > p:nth-child(2)::before {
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
`

export default
function About () {
  const theme = useContext(ThemeContext)

  return (
    <TextContainer theme={theme}>
      <TextBlock>
        <div>
          <p style={{ fontSize: 24 }}>About PubSub™</p>
        </div>

        <div style={{ height: 1, width: '100%', backgroundColor: theme.ashBay }}/>

        <div>
          <p>Summary</p>
          <p>
            PubSub™ is an organizationally decentralized platform for chat and streaming. Built to dismantle
            centralized control and return power to creators and users. Freedom of speech and communication for all.
          </p>
        </div>

        <div>
          <p>Observations</p>
          <p>
            Over the years, late-stage capitalism and concentrated wealth degraded everyday users&#39; quality of life.
            Platforms became technically worse, or got acquired by billionaires who gutted them and shifted their political
            outlook — coincidentally. Some platforms are designed to drain souls: gambling mechanics, porn-adjacent ads,
            algorithmic addiction by design.
          </p>
        </div>

        <div>
          <p>Problem</p>
          <p>
            Centralization of power and wealth. When one entity controls the platform, the code, and the decisions,
            users lose. Accountability evaporates. Quality degrades. Profits flow upward while creators and viewers
            get squeezed. The incentive structure is broken.
          </p>
        </div>

        <div>
          <p>Fix</p>
          <p>
            Dismantle it — not just at the application level, but structurally. PubSub is built differently from the ground up.
            <br /><br />
            <strong>PubSub Global Inc.</strong> is a public-benefit non-profit corporation that owns all intellectual property.
            Its mission: ensure the codebase evolves with the latest technological designs, prioritizing safety, user focus
            (technical and financial), speed, efficiency, and cost-effectiveness. The non-profit&#39;s board guarantees these
            principles remain intact. The code is open — available to the world to use, clone, fork, and rebuild.
            <br /><br />
            <strong>PubSub LLC</strong> is licensed by PubSub Global Inc. to operate this instance. PubSub LLC runs the service,
            manages infrastructure, and serves users — but operates under strict terms set by the non-profit. If PubSub LLC fails to
            uphold the mission, the license can be revoked. Radical transparency in code and operations forces continuous
            improvement. If we fall behind, competition takes market share or the non-profit replaces us entirely. Accountability by design.
          </p>
        </div>

        <div>
          <p>Note from Christian Larcomb</p>
          <p>
            I designed PubSub with triple-redundant anti-capture architecture. Each layer prevents a different failure mode of
            centralized platforms:
            <br /><br />
            <strong>1. Non-profit ownership</strong> → Can&#39;t be acquired. The IP is owned by a public-benefit corporation. No
            billionaire can buy it. No investor can pressure it. The mission is structurally protected.
            <br /><br />
            <strong>2. Revocable LLC license</strong> → Can&#39;t coast on mediocrity. PubSub LLC operates under terms set by the
            non-profit. If we fail to serve users, the license gets revoked. Competition or replacement forces us to improve continuously.
            <br /><br />
            <strong>3. AGPLv3 open code</strong> → Can&#39;t prevent competition. The code is yours. Clone it, fork it, run it anywhere.
            If this instance fails, someone else runs it. If the non-profit somehow gets compromised, the code is already out there.
            The people hold the power.
            <br /><br />
            If one accountability mechanism fails, two more catch it. This isn&#39;t a platform that might avoid corruption — it&#39;s
            a system structurally designed so it can&#39;t become what we&#39;re fighting against. This must be the case.
            <br /><br />
            There&#39;s another consideration: I cannot be compromised. By avoiding/preventing self-wealth from this endeavor,
            I cannot be captured by the thought models that come with it. With the code open and not held solely by me, I
            cannot radically shift the narrative and abuse user trust. When I pass, the mission continues without me — carried forward
            by those who share this vision for a people-first platform. It must continue on with PubSub Global Inc. as the steward of the codebase.
            I am nothing but a contributor to a larger project now. A small cog in the machine. Easily replaceable. That&#39;s the vision.
          </p>
        </div>

        <div>
          <p>Our Promise</p>
          <p>
            Everything we do is focused on providing better, safer, faster, more efficient user experiences. Creators and viewers
            are our everything. We will be unwavering in our support, driving better experiences and technologies to help
            independent creators thrive and shine.
            <br /><br />
            Built-in streaming tools replace OBS — configure scenes, sources, and overlays directly in the browser. Low-latency,
            high-quality chat and stream experiences. Dynamic moderation with configurable automod levels. Minimal, seamless design
            with low barrier to entry.
            <br /><br />
            Neutrality and truth-seeking guide every decision. Moderation policies prioritize safety across all demographics while
            respecting creators&#39; configured preferences. Platform efficiency means bigger cuts for creators — not less. We don&#39;t
            rely on investors or ads. Influence-free, sustainable by design. Rapid-response moderation from day one. As performance
            improves and costs drop, creator and viewer returns rise.
            <br /><br />
            Not just a replacement. A reset.
          </p>
        </div>

        <div>
          <p>Funding</p>
          <p>
            Two ways to support the mission:
            <br /><br />
            <strong>Donate to PubSub Global Inc.</strong> — the public-benefit non-profit driving this effort forward. Direct support
            for open-source development and structural innovation.
            <br /><br />
            <strong>Subscribe on the platform</strong> — hosted by PubSub LLC @ pubsubapp.com. The watch-seconds model allocates
            80% (which will increase over time as tech efficiency improves) directly to creators, second by second. Tiers unlock
            features — moderation options, higher stream quality, exclusive content, and more.
            <br /><br />
            All funds drive the mission: better technology, safer communities, and higher returns for creators. Every dollar delivers
            better user experiences.
          </p>
        </div>

        <div>
          <p>Roadmap</p>
          <ul>
            <li>Stabilize creator and viewer experiences across all content types.</li>
            <li>Launch digital marketplace for layout and style customization.</li>
            <li>Expand moderation automation to reduce negative interactions.</li>
            <li>Optimize network and system performance for scalability.</li>
            <li>Refine reporting and safety pipelines for a healthier community.</li>
            <li>Enable one-click multi-cast streaming where supported.</li>
            <li>Shorten feedback-to-release cycle for fixes and features.</li>
            <li>Deploy transparent watch-seconds earnings dashboard.</li>
            <li>Expand access tiers (Tier 1 → Tier 6) with new feature unlocks.</li>
            <li>Unify orbs, gifting, and payouts under a single transaction system.</li>
            <li>Upgrade search with real-time freshness and ranking transparency.</li>
            <li>Transition from Closed Beta to Early Access with creator onboarding.</li>
            <li>Launch transparency portal for uptime and safety metrics.</li>
            <li>Lay groundwork for shared-component mobile experience.</li>
          </ul>
        </div>

        <div>
          <p>Unbreakable infrastructure</p>
          <p>
            The infrastructure itself cannot be a failure mode. It&#39;s with you. The people. Take this software, run it on your own
            hardware, in any configuration. AGPLv3 means no one can shut it down, censor it, or control it. Even if our servers fail,
            the code lives on yours. Physical infrastructure is no longer a limitation — you have your own hardware. Use it accordingly.
            The key is the people. The power is yours.
          </p>
        </div>
      </TextBlock>

      <TextBlock style={{ paddingTop: 20 }}>
        <div>
          <p style={{ fontSize: 24 }}>For the nerds 🥸</p>
        </div>

        <div style={{ height: 1, width: '100%', backgroundColor: theme.ashBay }}/>

        <div>
          <p>Technical architecture</p>
          <p>
            Everything is built in-house. No third-party streaming software, no external dependencies for core functionality.
            Full control means faster iteration, better integration, and lower costs passed directly to users.
          </p>
        </div>

        <div>
          <p>Streaming infrastructure</p>
          <ul>
            <li>WebRTC-based streaming engine with MediaSoup for low-latency, high-quality broadcasts.</li>
            <li>Built-in layout and media tools — creators configure scenes, sources, and overlays directly in the browser.</li>
            <li>No OBS required. Stream from the web app with full control over quality, bitrate, and encoding.</li>
            <li>Multi-cast support for simultaneous streaming to multiple platforms (where supported).</li>
          </ul>
        </div>

        <div>
          <p>Moderation &amp; safety tools</p>
          <ul>
            <li>Dynamic automod levels configurable per creator — from relaxed to aggressive filtering.</li>
            <li>Real-time chat filtering with configurable banned words, phrases, and patterns.</li>
            <li>Mod-team management — creators assign roles, permissions, and moderation actions.</li>
            <li>Reporting pipeline with rapid-response review queues for safety violations.</li>
            <li>Automated flagging for repeat offenders and pattern-based abuse detection.</li>
          </ul>
        </div>

        <div>
          <p>Creator &amp; viewer tools</p>
          <ul>
            <li>Watch-seconds earnings dashboard with real-time transparency.</li>
            <li>Orbs and gifting system for direct creator support, unified with payouts.</li>
            <li>Custom layout marketplace for purchasing and sharing stream designs.</li>
            <li>Low-latency chat with emotes, mentions, and rich formatting.</li>
            <li>Tier-based feature unlocks — higher tiers access better quality, exclusive content, and advanced moderation.</li>
          </ul>
        </div>

        <div>
          <p>Infrastructure &amp; scalability</p>
          <ul>
            <li>Microservice architecture for independent scaling of chat, streaming, payments, and moderation systems.</li>
            <li>Distributed CDN for media delivery with edge-based caching.</li>
            <li>Real-time performance monitoring and uptime transparency portal.</li>
            <li>Open-source codebase under AGPLv3 — clone it, fork it, run your own instance.</li>
          </ul>
        </div>
      </TextBlock>

      <TextBlock style={{ paddingTop: 20 }}>
        <div>
          <p style={{ fontSize: 24 }}>Closed Beta</p>
        </div>

        <div style={{ height: 1, width: '100%', backgroundColor: theme.ashBay }}/>

        <div>
          <p>Current state</p>
          <p>
            We&#39;re in Closed Beta — not publicly accessible yet. Expect progress, not perfection. Active development
            is underway, improving performance, reliability, and polish with every build. Focus is on stability and
            seamless experience first.
            <br /><br />
            Payouts are not active during Closed Beta, but the system is being built and tested. When we transition
            to Early Access (publicly accessible), payouts will be ready, battle-tested, and reliable. Radical transparency —
            you know exactly where we stand.
          </p>
        </div>
      </TextBlock>

      <TextBlock style={{ paddingTop: 20 }}>
        <div>
          <p style={{ fontSize: 24 }}>More Info</p>
        </div>

        <div style={{ height: 1, width: '100%', backgroundColor: theme.ashBay }}/>

        <div>
          <p>PubSub Team</p>
          <p>
            PubSub is built by a small team — for now, that&#39;s one person wearing every hat.
            But this project is growing, and it&#39;ll need:
            <ul>
              <li>
                <strong>Engineers</strong> — backend, frontend, and capable of maintaining and improving all-things PubSub.
              </li>
              <li>
                <strong>Moderators</strong> — individuals committed to community integrity, fairness, and rapid response.
              </li>
              <li>
                <strong>Communications Experts</strong> — manage open dialogue with users, partners, and press while maintaining clear transparency.
              </li>
              <li>
                <strong>Accounting & Tax Specialists</strong> — oversee internal finances, creator payouts, and compliance.
              </li>
              <li>
                <strong>Security Engineers</strong> — handle data protection, anti-abuse systems, and platform reliability.
              </li>
            </ul>
            If that sounds like you, reach out to: <a href="mailto:team@pubsubllc.com" style={{ opacity: 0.7 }}>team@pubsubllc.com</a>.
          </p>
        </div>

        <div>
          <p>PubSub Global Inc. Board Members — URGENT</p>
          <p>
            The non-profit board is the final safeguard. The board ensures the mission stays intact, the codebase evolves
            with user-focused principles, and PubSub LLC remains accountable. This is not a ceremonial position — board members
            are the guardians of the structural integrity that prevents capture.
            <br /><br />
            We need board members aligned with the mission who understand what we&#39;re building and why it must be this way.
            People who recognize that freedom of communication requires structural protection, not just good intentions. People
            who will hold the line when pressure comes — and it will come.
            <br /><br />
            <strong>What we&#39;re looking for:</strong>
            <ul>
              <li>
                <strong>Mission alignment</strong> — you understand the triple-redundant anti-capture architecture and why it&#39;s necessary.
              </li>
              <li>
                <strong>Technical or legal expertise</strong> — software engineering, open-source governance, non-profit law, or platform policy.
              </li>
              <li>
                <strong>Integrity over influence</strong> — you can&#39;t be bought, pressured, or compromised. You&#39;re here for the mission.
              </li>
              <li>
                <strong>Long-term commitment</strong> — this isn&#39;t a resume line. The board must outlive any individual.
              </li>
            </ul>
            This needs to happen rapidly. If you understand what we&#39;re building and want to help protect it structurally,
            reach out to: <a href="mailto:team@pubsubglobalinc.com" style={{ opacity: 0.7 }}>team@pubsubglobalinc.com</a>.
          </p>
        </div>
      </TextBlock>
    </TextContainer>
  )
}
