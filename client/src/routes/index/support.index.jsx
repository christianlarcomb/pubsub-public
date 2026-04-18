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
  InlineLink,
  PublicSiteFooter,
  useHashAnchorNavigation,
  usePublicPageMeta
} from './public-page.shared.jsx'
import { CONTACT_CHANNELS, SIGN_IN_URL } from './public-content.js'

export default function Support() {
  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: Clear paths for help, account access, safety, and direct contact.',
    description: 'PubSub: Clear paths for help, account access, safety, and direct contact.'
  })

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Support</Eyebrow>
            <HeroTitle>Clear paths for help, account access, safety, and direct contact.</HeroTitle>
            <HeroLead>
              Support should feel operational, not ornamental. This page separates product help, account access, safety reporting,
              and general contact so people can act quickly without guessing which inbox does what.
            </HeroLead>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Response intent</CardTitle>
              <CardBody>
                Different support paths exist because platform help, legal questions, early access, and harm reporting should not all share the same queue.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section id='help'>
          <SectionHeader>
            <SectionEyebrow>Help</SectionEyebrow>
            <SectionTitle>Product questions and usage issues.</SectionTitle>
            <SectionLead>
              Help requests cover onboarding, account confusion, feature questions, and troubleshooting while the platform continues through beta.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Primary help channel</CardTitle>
            <CardBody>
              Reach product support at{' '}
              <InlineLink href={`mailto:${CONTACT_CHANNELS.find(channel => channel.id === 'help').address}`}>
                {CONTACT_CHANNELS.find(channel => channel.id === 'help').address}
              </InlineLink>
              .
            </CardBody>
          </Card>
        </Section>

        <Section id='sign-in'>
          <SectionHeader>
            <SectionEyebrow>Account Access</SectionEyebrow>
            <SectionTitle>Already have access? Use the account portal.</SectionTitle>
            <SectionLead>
              Sign-in and account management live on the account portal route rather than being buried inside marketing pages.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Sign in</CardTitle>
            <CardBody>
              Open the account portal at{' '}
              <InlineLink href={SIGN_IN_URL}>{SIGN_IN_URL}</InlineLink>
              .
            </CardBody>
          </Card>
        </Section>

        <Section id='report'>
          <SectionHeader>
            <SectionEyebrow>Safety</SectionEyebrow>
            <SectionTitle>Flag suspicious or harmful behavior quickly.</SectionTitle>
            <SectionLead>
              Safety reporting is part of the platform promise, so the public site should make that pathway prominent and unambiguous.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Safety reports</CardTitle>
              <CardBody>
                Send reports to{' '}
                <InlineLink href={`mailto:${CONTACT_CHANNELS.find(channel => channel.id === 'report').address}`}>
                  {CONTACT_CHANNELS.find(channel => channel.id === 'report').address}
                </InlineLink>
                .
              </CardBody>
            </Card>
            <Card>
              <CardTitle>What belongs here</CardTitle>
              <CardBody>
                Harassment, abusive behavior, suspicious activity, and platform-safety concerns that need review or escalation.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='contact'>
          <SectionHeader>
            <SectionEyebrow>Contact</SectionEyebrow>
            <SectionTitle>General and legal contact channels.</SectionTitle>
            <SectionLead>
              For everything else, the platform keeps direct inboxes for general inquiries, early access, and legal questions.
            </SectionLead>
          </SectionHeader>
          <Grid $columns={2}>
            {CONTACT_CHANNELS.filter(channel => channel.id !== 'help' && channel.id !== 'report').map(channel => (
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
