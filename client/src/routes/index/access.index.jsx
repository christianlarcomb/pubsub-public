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
  InlineLink,
  PublicSiteFooter,
  useHashAnchorNavigation
} from './public-page.shared.jsx'
import { SIGN_UP_URL } from './public-content.js'

export default function Access() {
  useHashAnchorNavigation()

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Early Access</Eyebrow>
            <HeroTitle>Beta access for people who can help sharpen the platform.</HeroTitle>
            <HeroLead>
              PubSub’s early-access messaging is now presented in the same system as the rest of the public site: clear expectations,
              clear fit, and a cleaner route into invite-code sign-up when approval already exists.
            </HeroLead>
            <ActionRow>
              <PrimaryButton onClick={() => window.location.href = 'mailto:request-early-access@pubsubllc.com'}>
                Request access
              </PrimaryButton>
              <SecondaryButton onClick={() => window.location.assign(SIGN_UP_URL)}>Have an invite code?</SecondaryButton>
            </ActionRow>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Purpose</CardTitle>
              <CardBody>
                Early access exists for calibration, not artificial exclusivity. Stability, fairness, and product clarity come before volume.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Overview</SectionEyebrow>
            <SectionTitle>Live testing with tighter feedback loops.</SectionTitle>
            <SectionLead>
              The beta is for pressure-testing creator workflows, viewer stability, moderation systems, and onboarding quality under real conditions.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Why access is limited</CardTitle>
              <CardBody>
                Smaller waves make it easier to verify performance, safety, and economics before the audience expands.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>What participants do</CardTitle>
              <CardBody>
                Use the platform seriously, give clear feedback, and help expose weak points before they become scale problems.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>What the team learns</CardTitle>
              <CardBody>
                Which creator tools matter most, where friction remains, and what must change before a broader launch is responsible.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Who We’re Looking For</SectionEyebrow>
            <SectionTitle>Creators, viewers, and builders with signal.</SectionTitle>
            <SectionLead>
              Access is not limited to one audience type. The best participants are people who improve the product by how they use it and how they communicate.
            </SectionLead>
          </SectionHeader>
          <Card>
            <BulletList>
              <li>Creators who want cleaner control over streams, podcasts, chat, and moderation.</li>
              <li>Viewers who value honest discovery and can articulate what feels broken or promising.</li>
              <li>Developers, moderators, designers, and operators who can help refine the platform direction.</li>
            </BulletList>
          </Card>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Participation</SectionEyebrow>
            <SectionTitle>Structured, mission-aligned beta involvement.</SectionTitle>
            <SectionLead>
              Participation can include NDAs, identity verification, feedback requests, and removal for behavior that undermines safety or trust.
            </SectionLead>
          </SectionHeader>
          <Card>
            <BulletList>
              <li>Early users may sign a short NDA to protect ongoing development.</li>
              <li>Feedback influences performance, policy, tooling, and creator economics directly.</li>
              <li>Participation is voluntary and subject to removal for violations or low-integrity conduct.</li>
            </BulletList>
          </Card>
        </Section>

        <Section>
          <SectionHeader>
            <SectionEyebrow>Invite Code</SectionEyebrow>
            <SectionTitle>Already approved? Go straight to account creation.</SectionTitle>
            <SectionLead>
              Invite-code onboarding remains its own path so approved users do not need to loop back through the request flow.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Sign up with a code</CardTitle>
            <CardBody>
              Use your invite code on the account portal at{' '}
              <InlineLink href={SIGN_UP_URL}>{SIGN_UP_URL}</InlineLink>
              .
            </CardBody>
          </Card>
        </Section>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
