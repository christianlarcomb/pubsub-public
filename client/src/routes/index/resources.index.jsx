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
  InlineLink,
  PublicSiteFooter,
  useHashAnchorNavigation,
  usePublicPageMeta
} from './public-page.shared.jsx'
import { CONTACT_CHANNELS, SOURCE_CODE_URL } from './public-content.js'

export default function Resources() {
  const navigate = useNavigate()

  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: The structural, legal, and contact surface for the public site.',
    description: 'PubSub: The structural, legal, and contact surface for the public site.'
  })

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Resources</Eyebrow>
            <HeroTitle>The structural, legal, and contact surface for the public site.</HeroTitle>
            <HeroLead>
              This page gathers the material that used to be spread loosely across About, Contact, and Legal. It now acts as
              the top-level resource hub while the deeper legacy pages remain available in a cleaner shared layout.
            </HeroLead>
            <ActionRow>
              <PrimaryButton onClick={() => navigate('/about')}>Read full about page</PrimaryButton>
              <SecondaryButton onClick={() => window.open(SOURCE_CODE_URL, '_blank', 'noopener,noreferrer')}>
                View source code
              </SecondaryButton>
            </ActionRow>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Public structure</CardTitle>
              <CardBody>
                Mission, ownership structure, legal docs, and direct team contact should be easy to locate without hunting through
                unrelated pages.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section id='about'>
          <SectionHeader>
            <SectionEyebrow>About PubSub</SectionEyebrow>
            <SectionTitle>Mission, ownership structure, and technical philosophy.</SectionTitle>
            <SectionLead>
              PubSub’s public story is not just aesthetic. The organizational structure exists to keep the code, mission, and
              service accountable over time.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Mission</CardTitle>
              <CardBody>
                Build a creator-first streaming and community platform that avoids ad-led compromise, keeps economics legible,
                and treats safety as infrastructure.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Stewardship model</CardTitle>
              <CardBody>
                PubSub Global Inc. holds the IP as a public-benefit non-profit while PubSub LLC operates the live instance under
                mission-bound licensing terms.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Technical posture</CardTitle>
              <CardBody>
                Core platform systems are intended to be built in-house and openly reviewable so the product can improve without
                locking users into opaque infrastructure decisions.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='open-source'>
          <SectionHeader>
            <SectionEyebrow>Open Source</SectionEyebrow>
            <SectionTitle>The code should remain inspectable, forkable, and structurally competitive.</SectionTitle>
            <SectionLead>
              The public materials already frame open code as an anti-capture mechanism. That means the repo should be a first-class
              destination, not an afterthought.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Review the codebase</CardTitle>
            <CardBody>
              Explore the public repository at{' '}
              <InlineLink href={SOURCE_CODE_URL} target='_blank' rel='noreferrer'>
                {SOURCE_CODE_URL}
              </InlineLink>
              . The goal is to make the platform auditable and replaceable if it ever fails to serve creators and users.
            </CardBody>
          </Card>
        </Section>

        <Section id='legal'>
          <SectionHeader>
            <SectionEyebrow>Legal</SectionEyebrow>
            <SectionTitle>Terms, trademark policy, and platform documents.</SectionTitle>
            <SectionLead>
              Legal documents remain on their dedicated route, but this hub makes their role clearer inside the public site hierarchy.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Terms of Service</CardTitle>
              <CardBody>Platform rules, account use, payments, data handling, and document references.</CardBody>
            </Card>
            <Card>
              <CardTitle>Trademark Policy</CardTitle>
              <CardBody>Guidance for use of PubSub marks and how identity is protected in public-facing materials.</CardBody>
            </Card>
            <Card>
              <CardTitle>Direct route</CardTitle>
              <CardBody>
                Visit the full legal surface on the{' '}
                <InlineLink href='/legal'>Legal page</InlineLink>.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='contact'>
          <SectionHeader>
            <SectionEyebrow>Contact</SectionEyebrow>
            <SectionTitle>Reach the right inbox without guesswork.</SectionTitle>
            <SectionLead>
              Support, safety, early access, and legal all have different jobs. Distinct channels make the platform feel more real and
              more accountable.
            </SectionLead>
          </SectionHeader>
          <Grid $columns={2}>
            {CONTACT_CHANNELS.map(channel => (
              <Card key={channel.id}>
                <CardTitle>{channel.label}</CardTitle>
                <CardBody>
                  <InlineLink href={`mailto:${channel.address}`}>{channel.address}</InlineLink>
                  <br />
                  <br />
                  {channel.description}
                </CardBody>
              </Card>
            ))}
          </Grid>
        </Section>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
