import React from 'react'

import {
  PageRoot,
  PageSurface,
  PageHero,
  HeroCopy,
  HeroAside,
  Eyebrow,
  HeroTitle,
  HeroLead,
  Section,
  SectionHeader,
  SectionEyebrow,
  SectionTitle,
  SectionLead,
  Grid,
  Card,
  CardTitle,
  CardBody,
  BulletList,
  PublicSiteFooter,
  useHashAnchorNavigation
} from './public-page.shared.jsx'

const roadmapItems = [
  'Stabilize creator and viewer experiences across all content types.',
  'Launch a marketplace for layout and style customization.',
  'Expand moderation automation and safety reporting.',
  'Improve scalability, transparency dashboards, and search freshness.',
  'Move from closed beta toward broader early access without sacrificing quality.'
]

export default function About() {
  useHashAnchorNavigation()

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>About PubSub</Eyebrow>
            <HeroTitle>A public platform structure built to resist capture.</HeroTitle>
            <HeroLead>
              The motto is simple: Let&apos;s stream. PubSub is described publicly as more than a product refresh. It is a structural
              attempt to replace ad-led, investor-led, and opaque platform incentives with a system designed around creators, viewers,
              and mission accountability.
            </HeroLead>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Core idea</CardTitle>
              <CardBody>
                Product quality, safety, and creator returns should improve because the structure demands it, not because branding says it does.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Summary</SectionEyebrow>
            <SectionTitle>Creator-first streaming and community infrastructure.</SectionTitle>
            <SectionLead>
              The public mission emphasizes decentralized accountability, open code, creator support, and platform honesty over ad-tech compromise.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>What it is</CardTitle>
              <CardBody>
                A chat and streaming platform built to support creators and communities with integrated tools, safer defaults, and cleaner incentives.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Why it exists</CardTitle>
              <CardBody>
                Existing platforms drift toward profit extraction, algorithmic manipulation, and weaker creator trust as they mature.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>What it rejects</CardTitle>
              <CardBody>
                Investor capture, ad-led product priorities, and opaque economic or moderation systems that users cannot meaningfully inspect.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Structure</SectionEyebrow>
            <SectionTitle>Non-profit stewardship plus a mission-bound operating company.</SectionTitle>
            <SectionLead>
              The About materials frame the corporate structure itself as a product safeguard. Ownership and operation are intentionally separated.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>PubSub Global Inc.</CardTitle>
              <CardBody>
                A public-benefit non-profit corporation intended to steward the intellectual property and keep the mission intact.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>PubSub LLC</CardTitle>
              <CardBody>
                The operating company that runs this live instance under terms that can be revoked if it fails the mission.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>AGPL posture</CardTitle>
              <CardBody>
                Open code is presented as an anti-capture mechanism: the system remains inspectable, forkable, and replaceable.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Promise</SectionEyebrow>
            <SectionTitle>Safer tools, cleaner economics, and faster iteration for creators.</SectionTitle>
            <SectionLead>
              The promise is practical: better production tools, transparent economics, stronger moderation, and a lower barrier to entry for independent creators.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Built-in production</CardTitle>
              <CardBody>Creators should be able to stream, configure scenes, and manage overlays directly in the platform.</CardBody>
            </Card>
            <Card>
              <CardTitle>Transparent returns</CardTitle>
              <CardBody>Watch-Seconds and tier logic are positioned as a more honest creator funding model than ad-driven platforms.</CardBody>
            </Card>
            <Card>
              <CardTitle>Safety by design</CardTitle>
              <CardBody>Reporting, automod, and policy clarity are intended to be part of the operating system, not a later patch.</CardBody>
            </Card>
          </Grid>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Roadmap</SectionEyebrow>
            <SectionTitle>Deliberate growth over hype cycles.</SectionTitle>
            <SectionLead>
              The roadmap in the public materials consistently favors stability, tooling, moderation, and creator economics before broad expansion.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Current priorities</CardTitle>
            <BulletList>
              {roadmapItems.map(item => (
                <li key={item}>{item}</li>
              ))}
            </BulletList>
          </Card>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Technical posture</SectionEyebrow>
            <SectionTitle>Built in-house where it matters.</SectionTitle>
            <SectionLead>
              The technical direction highlighted across the public copy is clear: own the critical product surface, reduce external dependency load,
              and pass efficiency improvements back into the user and creator experience.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Streaming infrastructure</CardTitle>
              <CardBody>WebRTC-oriented streaming, integrated creator tooling, and reduced dependence on external production software.</CardBody>
            </Card>
            <Card>
              <CardTitle>Moderation systems</CardTitle>
              <CardBody>Dynamic filtering, reporting pipelines, mod roles, and transparency around safety systems.</CardBody>
            </Card>
            <Card>
              <CardTitle>Economic systems</CardTitle>
              <CardBody>Watch-Seconds, Bits, and creator-facing payout visibility built into the platform model.</CardBody>
            </Card>
          </Grid>
        </Section>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
