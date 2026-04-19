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
  useHashAnchorNavigation
} from './public-page.shared.jsx'
import { CONTACT_CHANNELS } from './public-content.js'

export default function Contact() {
  useHashAnchorNavigation()

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Contact</Eyebrow>
            <HeroTitle>Direct channels for the conversations that matter.</HeroTitle>
            <HeroLead>
              Contact should feel easy to scan, mobile-friendly, and specific about where each message belongs. This page now mirrors
              the same public visual system as the rest of the site instead of looking like a separate older route.
            </HeroLead>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Channel discipline</CardTitle>
              <CardBody>
                Early access, product help, safety reports, legal requests, and general inquiries should not all compete inside one inbox.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Reach Out</SectionEyebrow>
            <SectionTitle>Choose the inbox that matches the task.</SectionTitle>
            <SectionLead>
              Clear routing makes it easier for the team to respond quickly and for users to feel like the platform has real operating structure behind it.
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
