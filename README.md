<p align="center">
  <a href="https://www.pubsubapp.com/">
    <img src="client/src/assets/svgs/logo/pubsub-icon.svg" alt="Logo" width="80" height="80">
  </a>

  <h1 align="center">PubSub</h1>

  <p align="center">
    The next-generation streaming platform built with common sense — fair, transparent, and ad-free.
    <br />
    <a href="https://www.pubsubapp.com/">View Demo</a>
    ·
    <a href="mailto:contact@pubsubllc.com">Report Bug</a>
    ·
    <a href="mailto:contact@pubsubllc.com">Request Feature</a>
  </p>
</p>

---

<!-- TABLE OF CONTENTS -->
## Table of Contents

* [About](#about)
  * [Mission](#mission)
    * [Next-Gen Streaming](#next-gen-streaming)
    * [Fairness by Design](#fairness-by-design)
    * [Safety & Moderation](#safety--moderation)
    * [Transparency & Accountability](#transparency--accountability)
    * [Integrity Over Growth](#integrity-over-growth)
    * [Human Platform](#human-platform)
  * [Our Approach](#our-approach)
    * [The Competitive Platform — PubSub LLC](#the-competitive-platform--pubsub-llc)
    * [The Open Foundation — PubSub Global Inc.](#the-open-foundation--pubsub-global-inc)
    * [Why This Matters](#why-this-matters)
  * [Built With](#built-with)
    * [Core Technologies](#core-technologies)
* [Service(s) Overview](#services-overview)
  * [Microservices](#microservices)
    * [Client](#client)
    * [Proxy (Reverse Proxy)](#proxy-reverse-proxy)
    * [Core](#core)
    * [Crypto](#crypto)
    * [CDN](#cdn)
    * [MDB (MongoDB)](#mdb-mongodb)
    * [MDBIN (MongoDB Interface)](#mdbin-mongodb-interface)
    * [PayIn (Payment Interface)](#payin-payment-interface)
    * [Session](#session)
    * [Stream](#stream)
    * [Chat](#chat)
* [Environment Variables](#environment-variables)
  * [Quick Start](#quick-start)
* [Advanced Configuration](#advanced-configuration)
  * [WireGuard VPN-only Access (Release + RC)](#wireguard-vpn-only-access-release--rc)
* [Testing](#testing)
  * [E2E Testing Suite](#e2e-testing-suite)
  * [Running E2E Tests](#running-e2e-tests)
  * [Test Structure](#test-structure)
  * [Test Categories](#test-categories)
  * [Prerequisites](#prerequisites)
* [Usage](#usage)
* [Roadmap](#roadmap)
* [Contributing](#contributing)
* [License](#license)
* [Contact](#contact)
* [Founder's Note](#founders-note)

---

<!-- ABOUT THE PROJECT -->
## About

Please read this section carefully, it will provide insights into the reasoning behind why this project exists and how 
to best use it moving forward. Thank you!

### Mission
PubSub was created to break the cycle of exploitation that defines modern streaming. Platforms built on ads, investors, 
and algorithmic control compromise integrity through bias and dependence. PubSub operates without outside influence — no 
investors, no advertisers, and no sponsors shaping direction. This independence ensures that every decision made is free of 
third-party pressure and rooted in fairness, safety, and user trust.

#### Next-Gen Streaming
Next-Gen means integration, not complication. Streaming, chat, podcasts, and community tools function together by design — 
no plug-ins, no ads, no external dependencies. Every tool on PubSub is engineered for simplicity, efficiency, and creative 
control, making setup and production effortless. Built-in streaming removes setup friction so creators can focus on content, 
not configuration.

#### Fairness by Design
Fairness is structural, not promotional. Watch-Seconds and Bits form a transparent economy where every second watched funds 
creators directly. 80% of all earnings flow back to creators, unaffected by sponsorship bias or algorithmic manipulation. 
Access tiers control stream fidelity, moderation tools, and viewer experience while maintaining platform sustainability.

#### Safety & Moderation
Safety is enforced through automation, consistency, and documented rules — not personal bias. Automated moderation filters, 
verified reporting, and system-level enforcement ensure users can connect freely without harm. Child safety and legal 
compliance are built directly into the infrastructure through real-time detection and mandated reporting.

#### Transparency & Accountability
PubSub exposes how discovery, moderation, and economics work. Search algorithms, moderation systems, and financial logic 
are documented, measurable, and reviewable. There are no shadow systems, no silent throttling, and no hidden multipliers — 
what users see reflects exactly how the system behaves.

#### Integrity Over Growth
PubSub will not scale at the expense of quality or ethics. We release deliberately — feature by feature — verifying 
performance, fairness, and safety before expanding scope. Speed matters, but integrity defines longevity, and stability 
defines trust.

#### Human Platform
PubSub is a platform for people, not engagement traps. AI-generated content used to simulate creators or farm interaction 
will not be tolerated. Authenticity is mandatory — every connection, every stream, every conversation must originate from 
a real human presence.

### Our Approach

PubSub operates through two complementary organizations, each serving a distinct purpose in our mission to democratize streaming platforms.

#### The Competitive Platform — PubSub LLC

PubSub LLC operates [pubsubapp.com](https://www.pubsubapp.com/) as the flagship instance of the PubSub platform. This is our proof of concept — a production-grade service that competes directly with Twitch, Discord, X (Twitter), OnlyFans, and other dominant platforms by offering something fundamentally better: a service designed for people, not profit extraction.

**The mission is simple:** demonstrate that a platform can thrive while treating creators fairly, operating transparently, and prioritizing user experience over engagement metrics. By building a commercially viable alternative, we prove the model works and set a standard for what streaming platforms should be.

#### The Open Foundation — PubSub Global Inc.

PubSub Global Inc. is the intellectual property holder and steward of the PubSub codebase. As a public-benefit non-profit corporation, its mission is to advance humanitarian efforts in communications technology and ensure the PubSub platform remains open, accessible, and educational.

**Core responsibilities:**
- Release the source code under the AGPLv3 license for public use, study, and modification
- Provide enterprise-level code as a learning resource for aspiring engineers, students, and industry professionals
- Encourage the creation of PubSub variants and forks — the more platforms built on these principles, the better

#### Why This Matters

We believe the future of social media should be decentralized, competitive, and democratic. By open-sourcing PubSub, we invite the world to:
- **Learn** from real-world, production-grade code
- **Fork** and operate your own variant of PubSub with your own vision
- **Compete** on merit, features, and values — not venture capital or network effects
- **Improve** the ecosystem through shared innovation

The more social media applications exist in the world, the more democratically refined the space becomes. We're not trying to own the market — we're trying to prove a better model exists and invite everyone to build on it.

Operate your own instance. Modify it to fit your community. Challenge us to do better. That's the point.

### Built With

Over the long term, we plan to walk through each dependency one-by-one and build our own versions to prevent dependency deprecation.

#### Core Technologies

**Frontend (React SPA):**
- [React](https://reactjs.org/) - UI framework with hooks and functional components
- [Material-UI (MUI)](https://mui.com/) - Component library and design system
- [React Redux](https://react-redux.js.org/) - State management
- [React Router](https://react-router.com/) - Client-side routing
- [Socket.IO Client](https://socket.io/) - Real-time bidirectional communication
- [Axios](https://axios-http.com/) - HTTP client for API calls
- [Mediasoup Client](https://mediasoup.org/) - WebRTC media streaming
- [Styled Components](https://styled-components.com/) - CSS-in-JS styling

**Backend (Node.js Microservices):**
- [Express.js](https://expressjs.com/) - Web application framework
- [Socket.IO](https://socket.io/) - Real-time bidirectional communication
- [MongoDB](https://mongodb.com/) with [Mongoose](https://mongoosejs.com/) - Database and ODM
- [Mediasoup](https://mediasoup.org/) - WebRTC SFU for media streaming
- [Stripe](https://stripe.com/) - Payment processing
- [Sharp](https://sharp.pixelplumbing.com/) - High-performance image processing

**Security & Authentication:**
- [bcrypt](https://www.npmjs.com/package/bcrypt) - Password hashing
- [jsonwebtoken](https://www.npmjs.com/package/jsonwebtoken) - JWT authentication
- [crypto-js](https://www.npmjs.com/package/crypto-js) - Cryptographic functions
- [express-rate-limit](https://www.npmjs.com/package/express-rate-limit) - API rate limiting

**Development & Build Tools:**
- [Webpack](https://webpack.js.org/) - Module bundling and asset optimization
- [ESLint](https://eslint.org/) - Code linting and style enforcement
- [Docker](https://docker.com/) - Containerization platform 
..., and many more. Please refer to the ``node_modules`` directory of each node for additional information.

---


<!-- GETTING STARTED -->
## Service(s) Overview

We'd like to take a moment to tell you that there is no rush to learning the entirety of this project. We fully
understand the scope of it may be massive BUT we are doing our best to make it digestible bit-by-bit. As the old adage
goes, Rome was not built in a day... and we expect nobody to learn about it in the same amount of time either.

### Microservices
This project leverages the concept of [microservices](https://en.wikipedia.org/wiki/Microservices). That is, we have a 
number of nodes that run independently of one another yet communicate to complete their clearly established purposes.

#### Client
First and foremost comes the Client node. The Client node rests behind the Reverse Proxy node, as with all nodes
in the network, and is powered by [NGINX](https://www.nginx.com/). The compiled application code which is stored on the 
NGINX server is powered by [React](https://reactjs.org/). During development however, you can use the command ``npm start``
while in the client directory to launch a local development server to view client code in real-time.

#### Proxy (Reverse Proxy)
Ah, the arbiter of routing, the [Reverse Proxy](https://en.wikipedia.org/wiki/Reverse_proxy)! Unfortunately, no clever
node naming with this one... This node, also being powered by [NGINX](https://www.nginx.com/), simply defines the way in 
which a client can interact with the node network. Additionally, it provides configurations for things such as rate-limiting
to protect the network from malicious behavior.

#### Core
Core is effectively the root node of the network... hence the name "Core". Again, we were not very original with the 
naming here... This actually holds true for all nodes... Continuing. Once a particular request is sent to Core, it will
communicate with all sub-nodes to complete and construct the request to be returned to a client. Ideally, this would not be
needed for a microservice network, but we have decided for the time being that it was best for Core to exist and additionally
handle pre-flight checks for intercommunication between nodes. This can be thought of as an additional node relay.

#### Crypto
It's not what you think! The Crypto node handles all things [cryptography](https://en.wikipedia.org/wiki/Cryptography) 
(NOT including cryptocurrency). The Crypto service handles requests to generate and decrypt a range of encryption algorithms, 
as well as generate [JSON Web-Tokens](https://jwt.io/) and [Snowflake IDs](https://en.wikipedia.org/wiki/Snowflake_ID) for 
client-side security and unique identification between objects in the database.

#### CDN
The Content Delivery Network node is responsible for storing and serving static assets such as images, videos, and user-uploaded 
content. The CDN node handles both the upload processing and delivery of these assets to clients.

#### MDB (MongoDB)
The MDB node is the MongoDB database service running in a Docker container. It provides persistent data storage for the entire platform using MongoDB's replica set configuration for high availability and data consistency.

#### MDBIN (MongoDB Interface)
The MDBIN node serves as the Express.js interface to the MongoDB database. It handles all database operations through secure, authenticated endpoints. Via JWT + Operation Aggregation, we ensure that sensitive user data (the "secured" sub-document of User schemas) is never exposed to unauthorized parties. The endpoints are generalized for ease of use while maintaining strict security controls.

#### PayIn (Payment Interface)
The PayIn node handles all payment processing through Stripe integration. Designed exclusively for Stripe interactions, it provides secure payment processing, subscription management, and transaction handling for the platform's monetization features.

#### Session
The Session node keeps track of all application updates and propagates that to the Client, Stream, and Chat nodes. Session,
as with the Stream and Chat nodes, leverage Web-Socket technology. Upon establishing a connection with the Session node,
the connection will handle authentication, then handle "messages" accordingly. More specifically, Session provides user
and Bubble information to the Client in real-time.

#### Stream
The Stream node is responsible for the processing and handling of Stream/audio streams. This is in large part powered by
cutting-edge [Web Real-time Communication (WebRTC)](https://webrtc.org/) technology. Given our networks topological
structure, we opted for a [Selective Forwarding Unit (SFU)](https://bloggeek.me/webrtcglossary/sfu/) approach to balance
performance, security, and ease of implementation. The Stream node establishes a connection to the Client node on Bubble
join.

Side Note:  
In the future, we may take an approach similar to [ION SFU](https://github.com/pion/ion-sfu) which is a pure 
[GO](https://en.wikipedia.org/wiki/Go_(programming_language)) implementation. We took a purely Javascript approach which 
may be easier to interpret for beginners but may produce not as efficient results affecting scalability. The most likely
outcome as that we will develop multiple language renditions of the Stream node and allow for our community to select on
preference.

#### Chat
As aforementioned, the Chat node being a WebSocket powered node, keeps track of all things messaging. As an example, upon 
joining the staging area of a Bubble (viewing the contents of the channel but not connecting your stream to it), you can 
interact with the channels' members via the messaging box.


<br>


### Quick Start

**Prerequisites:** Docker and Docker Compose must be installed and running. [Install Docker](https://docs.docker.com/get-docker/)

#### Clone the repository
```sh
git clone https://gitlab.com/pubsub-global-inc/pubsub.git
cd pubsub
```

#### Launch the application
```sh
docker compose -f docker-compose.dev.yml up
```

That's it. Docker Compose handles dependency installation, service orchestration, and networking automatically.

#### Compose Files

- **`docker-compose.dev.yml`** - Local development with hot-reload and debug logging
- **`docker-compose.pw.yml`** - Automated testing environment (Playwright E2E tests)
- **`docker-compose.release_and_release_candidate.yml`** - Shared strict build for release and release-candidate with hybrid proxy routing
- **`docker-compose.deploy.release_and_release_candidate.yml`** - Shared deploy configuration for release and release-candidate remote servers

#### Environment Configuration

⚠️ **Warning:** Each service uses `.template.env` files as a starting point. For custom configurations (database credentials, API keys, etc.), copy `.template.env` to `.env` in each service directory and update with your credentials. **Never commit `.env` files to version control.**

The default templates are sufficient for local development in most cases.

---

## Advanced Configuration

### WireGuard VPN-only Access (Release + RC)

This runbook sets up WireGuard on **Release** and/or **Release-Candidate** nodes (Oracle Linux 9) and optionally restricts exposed application ports so they are only reachable via the VPN. SSH is left untouched.

**Preferred approach:** use the interactive scripts in `tools/wireguard/` (reproducible, prompt-driven). This section intentionally keeps the steps short and points to those scripts.

#### Defaults / conventions
- **Release endpoint**: `<REL_PUBLIC_IP_OR_DNS>:51820`
- **Release-Candidate endpoint**: `<RC_PUBLIC_IP_OR_DNS>:51820`
- **App host (private IP)**: `<APP_HOST_PRIVATE_IP>`
- **Allowed app ports via VPN (optional lock-down)**:
  - TCP: `443, 43001, 43011, 43051, 43061, 43091`
  - UDP: `45000-45100`

#### Notes (Release vs Release-Candidate)
- **Different WireGuard subnets**: if you might be connected to both VPNs at the same time, use **non-overlapping** subnets.
  - Example convention:
    - Release: `10.100.0.0/24` (server `10.100.0.1`, client `10.100.0.2`)
    - Release-Candidate: `10.200.0.0/24` (server `10.200.0.1`, client `10.200.0.2`)
- **Avoid overlapping `AllowedIPs`**: if both tunnels claim routes to the same private CIDR, routing will conflict. The safest pattern is to keep `AllowedIPs` narrow (e.g. `/32` per host like `<APP_HOST_PRIVATE_IP>/32`) rather than routing an entire private CIDR through both VPNs.
- **Idempotency**: the scripts are safe to re-run:
  - Server setup reuses `/etc/wireguard/server.key` if it already exists.
  - Client setup can reuse `~/.wireguard/<name>.key` if it already exists.
  - If a config already exists, the scripts will ask before overwriting.

#### Preflight (optional): subnet collision check (macOS)
Before bringing up a tunnel on macOS, confirm you are not already using the chosen WireGuard subnet locally (example uses RC default `10.200.0.0/24`):

```bash
netstat -rn | grep -E '(^10\.200\.0\.0|^10\.200\.0\.1)' || true
```

If this prints routes for that subnet, pick a different unused /24 and adjust your server/client prompts accordingly.

#### 1) OCI (required)
Add an ingress rule to the target node’s NSG/Security List:
- Protocol: UDP
- Port: `51820`
- Source: your home public IP `/32` (recommended), or `0.0.0.0/0` if you want to connect from any network (still key-gated).

#### 2) Server setup (Oracle Linux 9)
SSH into the target node (Release or RC), then run the interactive server setup script:

```bash
cd tools/wireguard
sudo bash ./server_setup_oracle_linux9.sh
```

The script will:
- install `wireguard-tools`
- generate `/etc/wireguard/server.key` + `/etc/wireguard/server.pub`
- prompt for your first client public key
- write `/etc/wireguard/wg0.conf`
- optionally add VPN-only port lock-down via Docker `DOCKER-USER`
- enable/start `wg-quick@wg0`

#### 3) Client setup (macOS, no App Store required)
On your Mac, run the interactive client setup script:

```bash
cd tools/wireguard
bash ./client_setup_macos.sh
```

This script is designed to work without an Apple ID / App Store WireGuard app. It writes a config under `~/.wireguard/` and can bring the tunnel up with `wg-quick`.

#### 4) Verify
On the target node:

```bash
sudo wg show
```

On your Mac:

```bash
sudo wg show
```

Troubleshooting outputs to capture:
- `sudo wg show`
- `sudo iptables -S DOCKER-USER`

#### 5) Add/remove peers later (server)
To add additional engineers/devices (peers), run:

```bash
cd tools/wireguard
sudo bash ./server_peer_manage.sh
```

<!-- TESTING -->
## Testing

PubSub uses a comprehensive end-to-end (E2E) testing suite powered by Docker and Playwright for complete platform verification.

⚠️ **Prerequisites:** Docker must be installed and running on your system. The E2E test suite spins up containerized services to test the complete application stack. [Install Docker](https://docs.docker.com/get-docker/)

### E2E Testing Suite

The E2E testing infrastructure provides full-stack validation by spinning up the entire application stack:

- **Docker-Based Testing**: Launches complete `docker-compose.dev.yml` environment
- **Playwright Integration**: Browser-driven user workflows and interactions
- **API State Verification**: Direct database and API calls to validate system state
- **Health Checks**: Automated waiting for services to be ready
- **Custom Test Harness**: Specialized utilities in `api/test/e2e/`

### Running E2E Tests

```bash
# Run the complete E2E test suite
./api/test/e2e/scripts/run-e2e.sh
```

**What it does:**
1. Launches all Docker containers (API nodes + Client UI)
2. Waits for Core API and Client health checks to pass
3. Runs Playwright browser tests (user registration, login, streaming, etc.)
4. Validates system state through direct API calls
5. Generates comprehensive test reports

### Test Structure

The `api/test/` directory contains:

```
api/test/
├── e2e/
│   ├── scripts/
│   │   ├── run-e2e.sh          # Main E2E test runner
│   │   ├── docker-setup.sh     # Docker environment management
│   │   └── health-check.sh     # Service readiness verification
│   └── specs/                  # Playwright test specifications
│       ├── user-registration.test.js
│       ├── authentication.test.js
│       ├── streaming.test.js
│       └── chat-interactions.test.js
```

### Test Categories

1. **User Workflows** - Complete user journeys (registration → login → streaming)
2. **API Integration** - Backend service interactions and data flow
3. **Real-time Features** - WebRTC streaming, Socket.IO chat, live interactions
4. **Security Validation** - Authentication, authorization, data protection

### Prerequisites

- Docker & Docker Compose installed
- Node.js (for Playwright)
- Sufficient system resources (RAM/CPU for full stack)

For detailed testing documentation and troubleshooting, see the scripts and configuration files in `api/test/e2e/`.

---

<!-- ENVIRONMENT VARIABLES -->
## Environment Variables

The following environment variables are used by CI/CD environment scopes. Ensure the required ones are set before running deployment or publication pipelines.
Stripe access tiers use tier-based naming throughout checkout: runtime actions use `tier-1_subs` / `tier-1_gift`, paid Ad Support variants use actions such as `tier-2_ads_subs`, and environment variables keep shell-safe underscore variants such as `ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS`.

Key: `✓` = required, `-` = optional, empty = not required

| Variable | Env: release-candidate | Env: release | Env: release* | Env: agplv3-publication |
|----------|-------------------------|--------------|---------------|-------------------------|
| `CICD_APP_ARCHIVE_KEY` | ✓ | ✓ |  |  |
| `CICD_DEPLOY_ARCHIVE_KEY` | ✓ | ✓ |  |  |
| `DEPLOY_MONGODB_KEYFILE_BASE64` | ✓ | ✓ |  |  |
| `DEPLOY_OCI_URI` | ✓ | ✓ |  |  |
| `DEPLOY_SSH_KNOWN_HOSTS` | ✓ | ✓ |  |  |
| `DEPLOY_SSH_PRIVATE_KEY_BASE64_ENC` | ✓ | ✓ |  |  |
| `DEPLOY_SSL_CERT_BASE64` | ✓ | ✓ |  |  |
| `DEPLOY_SSL_KEY_BASE64` | ✓ | ✓ |  |  |
| `DEPLOY_TOKEN_REGISTRY_PASSWORD` | ✓ | ✓ |  |  |
| `DEPLOY_TOKEN_REGISTRY_USER` | ✓ | ✓ |  |  |
| `ENV_API_DATA_SALT` | ✓ | ✓ |  |  |
| `ENV_API_DB_ADMIN_PASS` | ✓ | ✓ |  |  |
| `ENV_API_DB_APPACCESS_PASS` | ✓ | ✓ |  |  |
| `ENV_API_ENTRA_CLIENT_ID` | ✓ | ✓ |  |  |
| `ENV_API_ENTRA_CLIENT_SECRET` | ✓ | ✓ |  |  |
| `ENV_API_ENTRA_TENANT_ID` | ✓ | ✓ |  |  |
| `ENV_API_HCAPTCHA_SECRET` | ✓ | ✓ |  |  |
| `ENV_API_CRYPTO_ACCESS_KEYS_MAX_AMOUNT` | - | - |  |  |
| `ENV_API_CRYPTO_BCRYPT_MAX_ARRAY_ITEMS` | - | - |  |  |
| `ENV_API_CRYPTO_BCRYPT_MAX_ITEM_CHARS` | - | - |  |  |
| `ENV_API_CRYPTO_BODY_LIMIT` | - | - |  |  |
| `ENV_API_CRYPTO_MAX_ARRAY_ITEMS` | - | - |  |  |
| `ENV_API_CRYPTO_MAX_ITEM_CHARS` | - | - |  |  |
| `ENV_API_INVITE_ONLY_MODE` | ✓ | ✓ |  |  |
| `ENV_API_JWT_SECRET` | ✓ | ✓ |  |  |
| `ENV_API_MAIL_SENDER_NOTIFICATIONS` | ✓ | ✓ |  |  |
| `ENV_API_MAIL_SENDER_SECURITY` | ✓ | ✓ |  |  |
| `ENV_ORG_NAME` |  |  | - |  |
| `ENV_ORG_SECURITY_TEAM_NAME` |  |  | - |  |
| `ENV_API_MDB_USER_LIMIT` | ✓ | ✓ |  |  |
| `ENV_API_MDB_USR_AND_PASS` | ✓ | ✓ |  |  |
| `ENV_API_MS_SECURE_KEY` | ✓ | ✓ |  |  |
| `ENV_API_NODE_ENV` | ✓ | ✓ |  |  |
| `ENV_API_SALT_ROUNDS` | ✓ | ✓ |  |  |
| `ENV_API_SFU_ANNOUNCED_IP` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_D` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E1` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_E2` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_F` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_M` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_O` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_BIT_BUNDLE_R` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_1_GIFT` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_1_SUBS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_2_GIFT` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS_ADS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_2_SUBS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_3_GIFT` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS_ADS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_3_SUBS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_4_GIFT` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS_ADS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_4_SUBS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_5_GIFT` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS_ADS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_5_SUBS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_6_GIFT` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS_ADS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_PRICE_ID_TIER_6_SUBS` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_REDIRECT_URL` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_SECRET_KEY` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_WEBHOOK_ENDPOINT_RNDM_STR` | ✓ | ✓ |  |  |
| `ENV_API_STRIPE_WEBHOOK_SECRET` | ✓ | ✓ |  |  |
| `ENV_API_USER_BANNED_PASS` | ✓ | ✓ |  |  |
| `ENV_API_USER_DEFAULT_PASS` | ✓ | ✓ |  |  |
| `ENV_API_USER_MOD_PASS` | ✓ | ✓ |  |  |
| `ENV_API_USER_ROOT_PASS` | ✓ | ✓ |  |  |
| `ENV_APP_PUBLIC_HOST` | ✓ | ✓ |  |  |
| `ENV_APP_PRIVATE_HOST` | ✓ | ✓ |  |  |
| `ENV_NCMEC_BASE` | ✓ | ✓ |  |  |
| `ENV_NCMEC_COMPANY_CONTACT_EMAIL` | ✓ | ✓ |  |  |
| `ENV_NCMEC_PASS` | ✓ | ✓ |  |  |
| `ENV_NCMEC_USER` | ✓ | ✓ |  |  |
| `ENV_REACT_APP_HCAPTCHA_SITE_KEY` | ✓ | ✓ |  |  |
| `AGPLV3_PUBLICATION_DEPLOY_KEY_BASE64` |  |  |  | - |
| `AGPLV3_PUBLICATION_HOST` |  |  |  | - |
| `AGPLV3_PUBLICATION_REPO_URL` |  |  |  | - |
| `AGPLV3_PUBLICATION_CONTRACTED_PRODUCER` |  |  |  | - |

**Note:** All variables must be properly configured with appropriate values for each environment before deployment. Protected and masked variables should remain secured in your CI/CD pipeline configuration.

**Client Routing Hosts:** `ENV_APP_PUBLIC_HOST` defines the public application host used for the shared `443` edge. `ENV_APP_PRIVATE_HOST` defines the private/VPN host used by the same client bundle for direct high-port access (for example `gm-island.pubsubapp.com` or a VPN-only private DNS name/IP). Release/release-candidate CI populates `CORS_ORIGINS` from the configured public/private browser hosts, so set these to the exact browser origins you expect users to load.

**Core Email Branding (Optional):** These variables control the organization/footer branding used by Core email templates:
- `ENV_ORG_NAME` — Organization/company name shown in Core email footers. Defaults to `PubSub Global Inc.` when unset.
- `ENV_ORG_SECURITY_TEAM_NAME` — Team label shown alongside the organization name in Core email footers. Defaults to `Security Team` when unset.

**AGPLv3 Publication (Optional):** The following variables are only required if you're publishing releases to a separate public repository (e.g., private GitLab for development, public GitLab/GitHub for AGPLv3 distribution):
- `AGPLV3_PUBLICATION_DEPLOY_KEY_BASE64` — SSH private key (base64-encoded) with write access to the public repository (protected, masked)
- `AGPLV3_PUBLICATION_HOST` — Git host for SSH key scanning (e.g., `gitlab.com`, `github.com`, `git.example.com`)
- `AGPLV3_PUBLICATION_REPO_URL` — Full SSH URL to the public repository (e.g., `git@gitlab.com:org/repo.git`)
- `AGPLV3_PUBLICATION_CONTRACTED_PRODUCER` — Optional contracted company name included in the public release tag message. Defaults to `PubSub Global Inc.` when unset or empty.

If your repository is already public, these variables are not needed. **Important:** AGPLv3 requires that you make the *actual deployed source code* available to network users, not sanitized or modified versions. Using a separate publication repository is a convenience tool, not a substitute for license compliance.

---

<!-- USAGE EXAMPLES -->
## Usage

PubSub is currently in **closed beta** and available by invitation only. The platform is designed as a next-generation 
streaming solution that prioritizes creator fairness, platform transparency, and community safety.

**Key Features:**
- Built-in streaming tools (no OBS, no plugins)
- Watch-Seconds economy (80% revenue to creators)
- Transparent algorithms and moderation
- Ad-free, investor-free platform
- Real-time collaboration and community tools

For access, please refer to the in-app "Closed Beta" information or contact the development team.

---

<!-- ROADMAP -->
## Roadmap
For feature requests and bug reports, please contact us at [report@pubsubllc.com](mailto:report@pubsubllc.com).

---

<!-- CONTRIBUTING -->
## Contributing

We welcome contributions from developers, designers, and community members who share our vision for a fair, transparent, 
and people-focused streaming platform.

Interested in helping out? We'd love to hear from you! Reach out to us at [help@pubsubllc.com](mailto:help@pubsubllc.com) 
to discuss how you can contribute to the project.

---

<!-- LICENSE -->
## License

Distributed under the GNU Affero General Public License v3.0 (AGPLv3). See `LICENSE` for more information.

---

<!-- CONTACT -->
## Contact

Chris 🐦 [Email](mailto:founder@pubsubllc.com)  
Chris 💻 [Gitlab](https://gitlab.com/christian.c.larcomb)  

---

## Founder's Note

**The Problem**

Over the years, late-stage capitalism and concentrated wealth degraded everyday users' quality of life. Platforms became technically worse, or got acquired by billionaires who gutted them and shifted their political outlook. Some platforms are designed to drain souls: gambling mechanics, porn-adjacent ads, algorithmic addiction by design. Centralization of power and wealth means users lose. Accountability evaporates. Quality degrades. The incentive structure is broken.

**The Fix**

PubSub is built differently from the ground up. Not just at the application level, but structurally.

I designed PubSub with triple-redundant anti-capture architecture. Each layer prevents a different failure mode of centralized platforms:

**1. Non-profit ownership** → Can't be acquired. The IP is owned by PubSub Global Inc., a public-benefit corporation. No billionaire can buy it. No investor can pressure it. The mission is structurally protected.

**2. Revocable LLC license** → Can't coast on mediocrity. PubSub LLC operates under terms set by the non-profit. If we fail to serve users, the license gets revoked. Competition or replacement forces us to improve continuously.

**3. AGPLv3 open code** → Can't prevent competition. The code is yours. Clone it, fork it, run it anywhere. If this instance fails, someone else runs it. If the non-profit somehow gets compromised, the code is already out there. The people hold the power.

If one accountability mechanism fails, two more catch it. This isn't a platform that might avoid corruption — it's a system structurally designed so it can't become what we're fighting against. This must be the case.

**Personal Accountability**

There's another consideration: I cannot be compromised. By avoiding/preventing self-wealth from this endeavor, I cannot be captured by the thought models that come with it. With the code open and not held solely by me, I cannot radically shift the narrative and abuse user trust. When I pass, the mission continues without me — carried forward by those who share this vision for a people-first platform. It must continue on with PubSub Global Inc. as the steward of the codebase. I am nothing but a contributor to a larger project now. A small cog in the machine. Easily replaceable. That's the vision.

Where we fall short, competition will keep us honest. Where we succeed, others will iterate and improve. Let's flood the world with platforms that connect us authentically, that compete on merit, that prove technology can amplify human potential without extracting our humanity.

The work continues. Together.

Christian C. Larcomb
