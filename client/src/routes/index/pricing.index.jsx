import React from 'react'
import styled from 'styled-components'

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
  useHashAnchorNavigation,
  usePublicPageMeta
} from './public-page.shared.jsx'
import { ORB_BUNDLE_META, SIGN_UP_URL, TIER_META } from './public-content.js'

const TierMetaRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 14px;
`

const TierMetaBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`

const TierMetaLabel = styled.span`
  color: rgba(255, 255, 255, 0.46);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
`

const TierMetaValue = styled.span`
  color: #fff;
  font-size: 15px;
  font-weight: 560;
`

const PriceBlock = styled.div`
  color: #fff;
  font-size: 28px;
  font-weight: 640;
  line-height: 1;
  letter-spacing: -0.04em;
`

const PriceSuffix = styled.span`
  color: rgba(255, 255, 255, 0.54);
  font-size: 14px;
  font-weight: 500;
  margin-left: 6px;
`

const BonusTag = styled.span`
  display: inline-flex;
  align-self: flex-start;
  margin-top: 10px;
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: rgba(255, 255, 255, 0.78);
  font-size: 12px;
  font-weight: 600;
`

const formatRate = ratePerWS => {
  if (!ratePerWS) return 'No Watch-Seconds allocation'
  return `${Math.round(ratePerWS * 1000000)} µ$/ws`
}

export default function Pricing() {
  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: Access tiers, creator returns, and a cleaner support model.',
    description: 'PubSub: Access tiers, creator returns, and a cleaner support model.'
  })

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Pricing</Eyebrow>
            <HeroTitle>Access tiers, creator returns, and a cleaner support model.</HeroTitle>
            <HeroLead>
              Pricing is framed here as platform access logic rather than status signaling. Higher tiers change quality ceilings,
              tool access, and the rate at which viewer time supports creators.
            </HeroLead>
            <ActionRow>
              <PrimaryButton onClick={() => window.location.assign(SIGN_UP_URL)}>Have an invite code?</PrimaryButton>
              <SecondaryButton onClick={() => window.location.assign('/early-access')}>Request access</SecondaryButton>
            </ActionRow>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Public promise</CardTitle>
              <CardBody>
                The public materials are consistent here: fewer hidden cuts, clearer value transfer, and a stronger financial base for creators.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section id='tiers'>
          <SectionHeader>
            <SectionEyebrow>Access Tiers</SectionEyebrow>
            <SectionTitle>Access tiers shape quality ceilings, tooling, and creator allocation.</SectionTitle>
            <SectionLead>
              The access model is not just a price ladder. It defines what you can create, how far your community can scale,
              what production quality you unlock, and how much viewer time contributes to creator returns.
            </SectionLead>
          </SectionHeader>

          <Grid>
            {TIER_META.map(tier => (
              <Card key={tier.id}>
                <TierMetaRow>
                  <TierMetaBlock>
                    <TierMetaLabel>{tier.label}</TierMetaLabel>
                    <CardTitle style={{ marginBottom: 0 }}>{tier.name}</CardTitle>
                  </TierMetaBlock>
                  <TierMetaBlock style={{ alignItems: 'flex-end' }}>
                    <TierMetaLabel>Price</TierMetaLabel>
                    <PriceBlock>
                      ${tier.monthlyCost}
                      <PriceSuffix>/month</PriceSuffix>
                    </PriceBlock>
                  </TierMetaBlock>
                </TierMetaRow>
                <CardBody style={{ marginBottom: 16 }}>{tier.summary}</CardBody>
                <TierMetaRow style={{ marginBottom: 16 }}>
                  <TierMetaBlock>
                    <TierMetaLabel>Watch-Seconds Rate</TierMetaLabel>
                    <TierMetaValue>{formatRate(tier.ratePerWS)}</TierMetaValue>
                  </TierMetaBlock>
                </TierMetaRow>
                <BulletList>
                  {tier.benefits.map(benefit => (
                    <li key={benefit}>{benefit}</li>
                  ))}
                </BulletList>
              </Card>
            ))}
          </Grid>
        </Section>

        <Section id='creator-returns'>
          <SectionHeader>
            <SectionEyebrow>Creator Returns</SectionEyebrow>
            <SectionTitle>Watch-Seconds and Orbs explain how value moves.</SectionTitle>
            <SectionLead>
              The public economics model emphasizes time-based creator support, direct support primitives, and visible payout logic
              instead of ad auctions. Access tiers affect creator allocation, while Orbs provide a direct support currency for users.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Watch-Seconds</CardTitle>
              <BulletList>
                <li>Audience time becomes a measurable creator support input.</li>
                <li>Higher access tiers multiply creator value per watch-second.</li>
                <li>The aim is to make payouts explainable instead of mystified.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>Orbs economy</CardTitle>
              <BulletList>
                <li>One support currency for gifts, boosts, and direct creator funding.</li>
                <li>Bundle pricing scales with bonus percentages instead of opaque value jumps.</li>
                <li>A unified economic surface for creators and viewers.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>Why it matters</CardTitle>
              <CardBody>
                The stated goal is to make low-to-mid creators more financially sustainable while keeping the platform model legible.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='orbs'>
          <SectionHeader>
            <SectionEyebrow>Orb Bundles</SectionEyebrow>
            <SectionTitle>Direct support packages built around a single in-platform currency.</SectionTitle>
            <SectionLead>
              The shop model already defines the bundle ladder. The pricing page now surfaces it directly so users can see the
              orb counts, bundle labels, and bonus percentages without needing to open the app UI first.
            </SectionLead>
          </SectionHeader>

          <Grid>
            {ORB_BUNDLE_META.map(bundle => (
              <Card key={bundle.id}>
                <TierMetaRow>
                  <TierMetaBlock>
                    <TierMetaLabel>Bundle</TierMetaLabel>
                    <CardTitle style={{ marginBottom: 0 }}>{bundle.label}</CardTitle>
                  </TierMetaBlock>
                  <TierMetaBlock style={{ alignItems: 'flex-end' }}>
                    <TierMetaLabel>Price</TierMetaLabel>
                    <PriceBlock>${bundle.amount}</PriceBlock>
                  </TierMetaBlock>
                </TierMetaRow>
                <CardBody>
                  {bundle.orbCount.toLocaleString()} Orbs
                  <br />
                  <br />
                  Direct support currency for gifts, boosts, and creator-facing economic actions across the platform.
                </CardBody>
                {bundle.bonus && <BonusTag>{bundle.bonus}</BonusTag>}
              </Card>
            ))}
          </Grid>
        </Section>

        <Section id='invite-code'>
          <SectionHeader>
            <SectionEyebrow>Invite Code Sign Up</SectionEyebrow>
            <SectionTitle>Already approved? Go straight to account creation.</SectionTitle>
            <SectionLead>
              Invite-code onboarding remains separate from the general early-access request flow so approved users can move directly into the account portal.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>Direct sign up</CardTitle>
            <CardBody>
              Use your invite code at{' '}
              <InlineLink href={SIGN_UP_URL}>{SIGN_UP_URL}</InlineLink>
              .
            </CardBody>
          </Card>
        </Section>

        <Section id='get-access'>
          <SectionHeader>
            <SectionEyebrow>Get Access</SectionEyebrow>
            <SectionTitle>Early access is for calibration, not artificial exclusivity.</SectionTitle>
            <SectionLead>
              The current beta messaging is focused on contributor fit, stability, and product refinement rather than volume for its own sake.
            </SectionLead>
          </SectionHeader>
          <Card>
            <CardTitle>What to expect</CardTitle>
            <BulletList>
              <li>Structured feedback and mission alignment matter more than raw reach.</li>
              <li>Creators, viewers, and builders can all be valuable beta participants.</li>
              <li>The goal is a stronger launch surface before access expands.</li>
            </BulletList>
          </Card>
        </Section>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
