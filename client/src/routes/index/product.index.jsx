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

export default function Product() {
  const navigate = useNavigate()

  useHashAnchorNavigation()

  usePublicPageMeta({
    title: 'PubSub: Built as one creator system, not five disconnected tools.',
    description: 'PubSub: Built as one creator system, not five disconnected tools.'
  })

  return (
    <PageRoot>
      <PageSurface>
        <PageHero>
          <HeroCopy>
            <Eyebrow>Product</Eyebrow>
            <HeroTitle>Built as one creator system, not five disconnected tools.</HeroTitle>
            <HeroLead>
              PubSub’s public product story is centered on integration: streaming, chat, moderation, and creator economics
              are designed to work together instead of making creators stitch together a fragile external stack.
            </HeroLead>
            <ActionRow>
              <PrimaryButton onClick={() => navigate('/pricing')}>See access tiers</PrimaryButton>
              <SecondaryButton onClick={() => navigate('/community')}>Why this exists</SecondaryButton>
            </ActionRow>
          </HeroCopy>

          <HeroAside>
            <Card>
              <CardTitle>Operating idea</CardTitle>
              <CardBody>
                Less setup friction, less hidden platform logic, and more direct control over the creator experience.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>What changes here</CardTitle>
              <CardBody>
                Instead of forcing traffic into a generic About page, each major product pillar now has its own anchored section.
              </CardBody>
            </Card>
          </HeroAside>
        </PageHero>

        <Section id='streaming'>
          <SectionHeader>
            <SectionEyebrow>Streaming</SectionEyebrow>
            <SectionTitle>Built-in next-gen streaming and production tools.</SectionTitle>
            <SectionLead>
              The goal is to remove the dependence on fragile third-party production software and let creators configure their
              core broadcast workflow directly inside the platform.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>In-browser production</CardTitle>
              <BulletList>
                <li>Configure scenes, sources, and overlays directly in the browser.</li>
                <li>No OBS dependency for the primary creator workflow.</li>
                <li>Streaming, podcasts, and community tools share the same operating surface.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>Low-friction setup</CardTitle>
              <BulletList>
                <li>Reduce plugin chains and hidden setup debt.</li>
                <li>Ship a cleaner onboarding path for smaller creators.</li>
                <li>Keep the production workflow close to the audience and moderation surfaces.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>Longer arc</CardTitle>
              <BulletList>
                <li>Multi-cast support where platform rules permit it.</li>
                <li>Marketplace-driven layouts and customization.</li>
                <li>Performance improvements that feed back into creator returns.</li>
              </BulletList>
            </Card>
          </Grid>
        </Section>

        <Section id='chat'>
          <SectionHeader>
            <SectionEyebrow>Chat</SectionEyebrow>
            <SectionTitle>Conversation is part of the product, not an afterthought beside it.</SectionTitle>
            <SectionLead>
              PubSub positions chat as real-time community infrastructure: low-latency interaction, role-aware moderation,
              and richer creator control over how communities behave.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Real-time community layer</CardTitle>
              <CardBody>
                Mentions, formatting, creator controls, and fast interaction are meant to live beside the stream instead of
                being outsourced to a disconnected service.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Creator-owned behavior</CardTitle>
              <CardBody>
                Community rules, mod roles, and filtering levels are intended to be configurable without burying creators in
                fragmented admin flows.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Unified audience context</CardTitle>
              <CardBody>
                Chat, stream, and viewer support systems stay close together so moderation, payouts, and participation reflect
                the same underlying user activity.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <Section id='moderation'>
          <SectionHeader>
            <SectionEyebrow>Moderation</SectionEyebrow>
            <SectionTitle>Safety and fairness are treated like architecture.</SectionTitle>
            <SectionLead>
              The public materials already make this clear: moderation cannot be a cosmetic policy page. It needs real product
              surfaces, transparent enforcement goals, and strong reporting paths from day one.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Automated filters</CardTitle>
              <BulletList>
                <li>Configurable automod levels for different creator needs.</li>
                <li>Real-time pattern filtering and reporting support.</li>
                <li>Structured enforcement instead of arbitrary vibe-based decisions.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>Safety-first reporting</CardTitle>
              <BulletList>
                <li>Rapid-response review goals for harmful behavior.</li>
                <li>Clear safety reporting channels for users and creators.</li>
                <li>Policy surfaces that can be read and audited publicly.</li>
              </BulletList>
            </Card>
            <Card>
              <CardTitle>Authenticity standard</CardTitle>
              <BulletList>
                <li>Human-first platform positioning over synthetic engagement farms.</li>
                <li>Clearer expectations around abuse, manipulation, and prohibited content.</li>
                <li>Safer defaults before scale, not after a growth spike.</li>
              </BulletList>
            </Card>
          </Grid>
        </Section>

        <Section id='economics'>
          <SectionHeader>
            <SectionEyebrow>Creator Economics</SectionEyebrow>
            <SectionTitle>Watch-Seconds and Orbs are meant to make value legible.</SectionTitle>
            <SectionLead>
              Public-facing pricing and creator economics are separated now, but the product goal is the same: tie platform value
              back to real audience time and direct support instead of algorithmic opacity.
            </SectionLead>
          </SectionHeader>
          <Grid>
            <Card>
              <CardTitle>Watch-Seconds</CardTitle>
              <CardBody>
                Audience time is treated as a measurable funding primitive. Higher access tiers increase creator allocation rather
                than simply selling status.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Orbs</CardTitle>
              <CardBody>
                One currency model is meant to unify tips, gifts, boosts, and subscriptions without relying on predatory bundle math.
              </CardBody>
            </Card>
            <Card>
              <CardTitle>Transparent splits</CardTitle>
              <CardBody>
                The public promise is straightforward: fewer hidden cuts, more visible math, and a stronger baseline for low-to-mid creators.
              </CardBody>
            </Card>
          </Grid>
        </Section>

        <PublicSiteFooter />
      </PageSurface>
    </PageRoot>
  )
}
