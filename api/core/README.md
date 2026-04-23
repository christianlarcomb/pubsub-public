## Required Outlook configuration

To enable automated emails via Microsoft Graph, complete the tenant setup and set the following environment variables.

### 1) Tenant setup (Microsoft 365)
1.  **Register an App (Daemon)** in Entra ID and create a client secret.
2.  **API Permissions**: Add `Microsoft Graph` -> `Application permissions` -> `Mail.Send`. **Grant Admin Consent**.
3.  **Restrict Scope (Exchange Online)**:
    *   Create a mail-enabled security group (e.g., `SystemEmailSenders`).
    *   Add ALL allowed sender addresses to this group:
        *   `no-reply.security@pubsubllc.com`
        *   `no-reply.notifications@pubsubllc.com`
        *   `no-reply.security.dev@pubsubllc.com`
        *   `no-reply.notifications.dev@pubsubllc.com`
    *   Apply an **Application Access Policy** via PowerShell:
        ```powershell
        New-ApplicationAccessPolicy -AppId <YOUR_APP_ID> -PolicyScopeGroupId "SystemEmailSenders@pubsubllc.com" -AccessRight RestrictAccess -Description "Restrict App to system senders"
        ```

### 2) Environment variables
Core helpers read these values to determine which identity to send as.

```bash
# Auth Credentials
API_ENTRA_TENANT_ID=<tenant-guid>
API_ENTRA_CLIENT_ID=<app-id-guid>
API_ENTRA_CLIENT_SECRET=<secret-value>

# Sender Identities (Configurable per environment)
API_MAIL_SENDER_SECURITY=no-reply.security@pubsubllc.com        # Used for 2FA, Verification, Recovery
API_MAIL_SENDER_NOTIFICATIONS=no-reply.notifications@pubsubllc.com  # Used for general updates
```

### 3) Implementation notes
*   **Core Service**: Uses `client_credentials` flow.
*   **Helpers**:
    *   `api/core/helpers/SendVerificationEmail_t.js` (Uses SECURITY sender)
    *   `api/core/helpers/SendRecoveryEmail_t.js` (Uses SECURITY sender)
    *   `api/core/helpers/SendNotificationEmail_t.js` (Uses NOTIFICATIONS sender)
*   **Security**: If the app attempts to send as a user NOT in the allowed group, Graph API will return `403 Forbidden`.
