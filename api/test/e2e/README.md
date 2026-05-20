# E2E Test Suite

## Overview

This directory contains End-to-End (E2E) tests for the PubSub platform using Playwright. The test suite focuses on API testing and includes comprehensive security validation.

## Test Statistics

**Total Tests**: 74 tests across 9 test files

### Test Files

1. **`api-core.spec.js`** - Core API tests (user creation, login, query, update, token refresh)
2. **`api-core-security.spec.js`** - Security tests (NoSQL injection, token manipulation, XSS, privilege escalation)
3. **`api-core-password-recovery.spec.js`** - Password recovery and reset flows
4. **`api-core-content.spec.js`** - Content creation, query, and update
5. **`api-session.spec.js`** - Session node tests
6. **`api-mdbin.spec.js`** - MDBIN node tests
7. **`api-crypto.spec.js`** - Crypto node tests (JWT generation, encryption)
8. **`api-cdnin.spec.js`** - CDNIN node tests (file upload)
9. **`registration.spec.js`** - Browser-based UI registration test

### Test Categories

Tests are tagged with either `@success` or `@fail`:

- **`@success`**: Tests that expect successful operations (200 status codes)
- **`@fail`**: Tests that expect failures/errors (400+ status codes) - security/validation tests

## Test Mode Toggle

The test suite supports three execution modes:

### 1. `all_success` - Success Cases Only
Run only tests tagged with `@success`. Use this for pre-PR validation to ensure the platform is operational.

```bash
E2E_TEST_MODE=all_success ./scripts/run-e2e.sh
# or
E2E_TEST_MODE=all_success npx playwright test
```

### 2. `all_fail` - Failure/Security Cases Only
Run only tests tagged with `@fail`. Use this to validate security and error handling.

```bash
E2E_TEST_MODE=all_fail ./scripts/run-e2e.sh
# or
E2E_TEST_MODE=all_fail npx playwright test
```

### 3. `mixed` - All Tests (Default)
Run all tests (both success and failure cases). This is the default mode and should be used in CI/CD pipelines.

```bash
./scripts/run-e2e.sh
# or
E2E_TEST_MODE=mixed npx playwright test
# or
npx playwright test  # (mixed is default)
```

## Running Tests

### Prerequisites

1. **Docker & Docker Compose**: Required to run all microservices
2. **Environment Setup**: Run `cicd/utilities/multi.gen_envs.sh` to generate `.env` files
3. **Dependencies**: Install E2E test dependencies (`npm install`)
4. **Playwright Browsers**: Install Playwright browsers (`npx playwright install`)

### Using the Test Runner Script

```bash
# Run all tests (mixed mode - default)
./scripts/run-e2e.sh

# Run only success cases (for devs pre-PR)
E2E_TEST_MODE=all_success ./scripts/run-e2e.sh

# Run only failure/security cases
E2E_TEST_MODE=all_fail ./scripts/run-e2e.sh
```

### Manual Execution

```bash
# 1. Generate .env files
cd ../../..
./cicd/utilities/multi.gen_envs.sh

# 2. Build client for Playwright mode
cd client
REACT_APP_PLAYWRIGHT_MODE=true npm run build
cd ..

# 3. Start services
docker-compose -f docker-compose.pw.yml up -d --build

# 4. Wait for services (check healthchecks)
# Core: http://localhost:43000/api/v1/core/healthcheck/all

# 5. Run tests
cd api/test/e2e
npm install
npx playwright install --with-deps

# Run all tests
npx playwright test

# Run only success cases
E2E_TEST_MODE=all_success npx playwright test

# Run only failure cases
E2E_TEST_MODE=all_fail npx playwright test

# Run specific test file
npx playwright test api-core.spec.js

# Run with UI mode
npx playwright test --ui

# Run in debug mode
npx playwright test --debug
```

## Test Coverage

### Core API Endpoints Tested

✅ **Tested:**
- `GET /api/v1/core/healthcheck/all`
- `POST /api/v1/core/create` (user and content creation)
- `POST /api/v1/core/update` (user and content updates)
- `POST /api/v1/core/access/login`
- `POST /api/v1/core/access/refresh`
- `POST /api/v1/core/access/recovery`
- `POST /api/v1/core/access/reset`

❌ **Not Tested (by design - bypassed in Playwright mode):**
- `POST /api/v1/core/verify/email` - Email verification bypassed in PW mode
- `POST /api/v1/core/2fa/enroll` - 2FA bypassed in PW mode
- `POST /api/v1/core/2fa/remove` - 2FA bypassed in PW mode
- `POST /api/v1/core/2fa/login/email` - 2FA bypassed in PW mode

### Security Test Coverage

The security test suite (`api-core-security.spec.js`) includes:

- **NoSQL Injection**: Tests for injection attempts in email and user creation
- **Path Traversal**: Tests for directory traversal attempts in file paths
- **XSS Attacks**: Tests for script injection in user data
- **Privilege Escalation**: Tests for attempts to modify permission levels
- **Rate Limiting**: Tests for rapid successive requests
- **Malformed Requests**: Tests for invalid JSON, extremely long strings, null/undefined values

### Other Nodes Tested

- **Session Node**: Healthcheck, session queries
- **MDBIN Node**: Healthcheck, document queries
- **Crypto Node**: Healthcheck, JWT generation, snowflake ID generation, AES encryption/decryption
- **CDNIN Node**: Healthcheck, file uploads, path traversal prevention

## Authentication in Tests

### Default Users

The database includes default users that can be used for authenticated operations:

- **ROOT**: `root@pubsubllc.com` - Root/admin user
- **MOD**: `mod@pubsubllc.com` - Moderator user
- **DEFAULT**: `default@pubsubllc.com` - Standard user
- **BANNED**: `banned@pubsubllc.com` - Banned/suspended user

Passwords can be set via environment variables:
- `E2E_ROOT_PASSWORD`
- `E2E_MOD_PASSWORD`
- `E2E_DEFAULT_PASSWORD`
- `E2E_BANNED_PASSWORD`

If not set, defaults to `'REPLACE'` (as configured in database initialization).

### Authentication Requirements

**Operations that DO NOT require authentication:**
- User account creation (`POST /api/v1/core/create` for users) - Uses hCaptcha instead

**Operations that REQUIRE authentication (AJWT token):**
- Content creation (`POST /api/v1/core/create` for content)
- Content updates (`POST /api/v1/core/update` for content)
- User updates (`POST /api/v1/core/update` for users)
- File uploads (`POST /api/v1/cdnin/create`)

### Using Authentication Helpers

```javascript
import { loginWithDefaultUser, getAuthToken } from '../helpers/api-utils.js'

// Login and get full auth object
const auth = await loginWithDefaultUser('DEFAULT')
const ajwt = auth.ajwt
const sjwt = auth.sjwt
const uuid = auth.uuid

// Or just get the token
const ajwt = await getAuthToken('DEFAULT')
```

## Test Structure

Each test file follows this structure:

```javascript
test.describe('Feature Name', () => {
  test.beforeAll(async () => {
    // Login with default user for authenticated operations
    const auth = await loginWithDefaultUser('DEFAULT')
    ajwt = auth.ajwt
  })

  test('@success should perform valid operation', async () => {
    // Test expects 200 status
  })

  test('@fail should reject invalid input', async () => {
    // Test expects 400+ status
  })
})
```

## Environment Variables

- `E2E_TEST_MODE`: Test execution mode (`all_success`, `all_fail`, or `mixed`)
- `PW_BASE_URL`: Base URL for Playwright tests (default: `https://localhost`)
- `API_MS_SECURE_KEY`: Microservice secure key for internal API calls

## Troubleshooting

### Services Won't Start
- Check if ports are already in use
- Verify `.env` files exist and have correct values
- Check Docker logs: `docker-compose logs [service-name]`

### Tests Timeout
- Increase timeout in Playwright config
- Check if services are actually running
- Verify healthcheck endpoints are responding

### Import Errors
- Verify ES module syntax (`import`/`export`)
- Check file paths (relative to test directory)
- Ensure `package.json` has `"type": "module"`

## Contributing

When adding new tests:

1. **Tag tests appropriately**: Use `@success` for expected success cases, `@fail` for expected failures
2. **Follow existing patterns**: Use similar structure to existing test files
3. **Add security tests**: Include security validation for new endpoints
4. **Update this README**: Document new test files and coverage

## Related Documentation

- **[ARCHITECTURE.md](../../_docs_/test/ARCHITECTURE.md)** - Testing architecture overview
- **[TEST_COVERAGE_SUMMARY.md](TEST_COVERAGE_SUMMARY.md)** - Detailed coverage breakdown

