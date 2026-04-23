import React from 'react'
import { useNavigate } from 'react-router-dom'

import {
  PageRoot,
  PageSurface,
  PageHero,
  HeroCopy,
  HeroAside,
  Eyebrow,
  HeroTitle,
  HeroLead,
  ActionRow,
  PrimaryButton,
  SecondaryButton,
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
  useHashAnchorNavigation,
  usePublicPageMeta
} from './public-page.shared.jsx'

const roadmapItems = [
  'Stabilize creator and viewer experiences across all content types.',
  'Launch marketplace support for layout and style customization.',
  'Expand moderation automation and safety reporting.',
  'Improve scalability, search freshness, and payout visibility.',
  'Transition from closed beta toward broader early access with stronger creator onboarding.'
]

export default function Community() {
  const navigate = useNavigate()

  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: Build a healthier culture before trying to scale it.',
    description: 'PubSub: Build a healthier culture before trying to scale it.'
  })

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Community</Eyebrow>
            <HeroTitle>Build a healthier culture before trying to scale it.</HeroTitle>
            <HeroLead>
              PubSub’s community story combines onboarding discipline, creator fit, mission alignment, and roadmap realism.
              The beta is not being framed as exclusivity. It is being framed as calibration.
            </HeroLead>
            <ActionRow>
              <PrimaryButton onClick={() => navigate('/early-access')}>Request early access</PrimaryButton>
              <SecondaryButton onClick={() => navigate('/support')}>Need support?</SecondaryButton>
            </ActionRow>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Core principle</CardTitle>
              <CardBody>
                Integrity matters more than hype. The public-facing community promise is careful growth, better defaults, and
                clearer expectations for how creators and viewers participate.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section id='early-access'>
          <SectionHeader>
            <SectionEyebrow>Early Access</SectionEyebrow>
            <SectionTitle>Invite people who improve the platform, not people who merely inflate it.</SectionTitle>
            <SectionLead>
              The current early-access materials emphasize focused beta participation, stable feedback loops, and real-world testing
              of performance, moderation, and creator workflows.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Why the beta exists</CardTitle>
              <CardBody>
                Pressure-test the system under live conditions before widening access. Stability, policy clarity, and safety all need
                to harden before scale becomes a goal.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Who fits best</CardTitle>
              <CardBody>
                Creators, viewers, designers, developers, and moderators who can deliver clear feedback and genuinely care about the mission.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Participation standard</CardTitle>
              <CardBody>
                Early participation may involve NDAs, structured feedback, identity verification, and removal for harmful or low-integrity behavior.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='creators'>
          <SectionHeader>
            <SectionEyebrow>For Creators</SectionEyebrow>
            <SectionTitle>Designed for people who want cleaner control over the work.</SectionTitle>
            <SectionLead>
              PubSub is openly targeting creators tired of hidden ranking logic, ad-led incentives, and toolchains that get more complex
              as the platform gets richer.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Creator profile</CardTitle>
              <BulletList>
                <li>People who value control over stream setup and moderation.</li>
                <li>Builders who prefer transparent systems to algorithm chasing.</li>
                <li>Communities that want a cleaner baseline before scale.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>What they get</CardTitle>
              <BulletList>
                <li>Integrated tools instead of plugin sprawl.</li>
                <li>Economics tied to measurable audience time.</li>
                <li>A platform posture that treats viewers and moderators as part of the product.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>What they avoid</CardTitle>
              <BulletList>
                <li>Advertiser pressure shaping product priorities.</li>
                <li>Unclear moderation culture and inconsistent enforcement.</li>
                <li>Opaque payout and discovery systems that are difficult to trust.</li>
              </BulletList>
            </Card>
          </Grid>
        </Section>

        <Section id='mission'>
          <SectionHeader>
            <SectionEyebrow>Mission</SectionEyebrow>
            <SectionTitle>Replace exploitative platform patterns with transparent, accountable systems.</SectionTitle>
            <SectionLead>
              The existing mission writing is consistent: no investor-led product capture, no ad dependence, and no tolerance for
              safety theater masquerading as trust.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Independence</CardTitle>
              <CardBody>
                No investors, advertisers, or sponsors setting the direction. That independence is supposed to preserve product honesty.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Fairness</CardTitle>
              <CardBody>
                Watch-Seconds, Orbs, moderation, and search all aim to be measurable and explainable rather than hidden behind brand language.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Human platform</CardTitle>
              <CardBody>
                The community vision prioritizes real creators, real moderation, and real trust over synthetic engagement or growth-at-any-cost behavior.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='roadmap'>
          <SectionHeader>
            <SectionEyebrow>Roadmap</SectionEyebrow>
            <SectionTitle>Ship deliberately, then widen the surface.</SectionTitle>
            <SectionLead>
              The roadmap already exists across the About page and article content. This section makes it visible from the new top-level navigation.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Current direction</CardTitle>
            <BulletList>
              {roadmapItems.map(item => (
                <li key={item}>{item}</li>
              ))}
            </BulletList>
          </Card>
        </Section>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
