
# 34. FINAL ACCOUNT ARCHITECTURE, AUTHENTICATION AND ACCESS CONTROL

Implement a centralized, secure and scalable authentication system for EM Social AI, a product by EM Space.

Use a single shared Supabase Auth system, PostgreSQL database and backend.

Do not create separate authentication systems for individual customers, agencies and administrators.

## 34.1 Application Access

Configure three application entry points:

- `yourdomain.com` — Public marketing website
- `app.yourdomain.com` — Customer application
- `admin.yourdomain.com` — Protected Super Admin application

All application entry points should share the same backend infrastructure while maintaining appropriate security and access restrictions.

## 34.2 User Roles

Implement three primary authorization roles:

1. `SUPER_ADMIN`
2. `WORKSPACE_ADMIN`
3. `ORGANIZATION_ADMIN`

Individual and agency customers must both use the `WORKSPACE_ADMIN` role.

Their commercial subscription determines their account capacity, available features and dashboard experience.

Do not treat subscription plans as security roles.

Keep authorization roles, commercial entitlements, account statuses and social account permissions independent.

## 34.3 Super Admin Authentication

Super Admin represents the EM Social AI platform owner and authorized internal administrators.

Requirements:

- Dedicated administrative login portal.
- Email and password authentication.
- Mandatory multi-factor authentication.
- No public registration.
- Secure administrator invitation process.
- Password recovery.
- Restricted administrative sessions.
- Session revocation.
- Administrative activity logging.
- Additional confirmation for sensitive administrative operations.

Create the first Super Admin through a secure, documented internal initialization process.

Do not hardcode administrator passwords or credentials.

Only an appropriately authorized Super Admin may grant additional administrative privileges.

Administrative permissions must never be assignable through public registration, customer settings or user-editable profile information.

All administrative API endpoints must independently verify administrative permission, current account status and the required authentication assurance level.

## 34.4 Individual Customer Authentication

Individual customers should register through the public customer application.

Support:

- Email and password registration.
- Google sign-in.
- Email verification.
- Password reset.
- Optional multi-factor authentication.

Registration should automatically create an independent workspace.

The user may select EM Solo and purchase additional account slots according to configured subscription limits.

Show a simplified customer dashboard suitable for managing one or a few businesses.

The customer should be able to upgrade to an agency plan without creating a new account or losing existing data.

## 34.5 Agency Customer Authentication

Agency customers should follow the same registration and authentication process as individual customers.

An agency subscription unlocks:

- Agency dashboard.
- Higher social-account capacity.
- Multiple organization management.
- Organization administrator invitations.
- Consolidated usage information.
- Consolidated billing.
- Independent client strategies and publishing schedules.

An agency administrator must only access workspaces and organizations where they have valid administrative membership.

Do not allow access to other agencies' data.

## 34.6 Organization Admin Authentication

Organization Admin access must be invitation-based.

An authorized Workspace Admin can invite a user to manage a particular organization.

The invitation workflow must include:

1. Enter the invited user's email address.
2. Select the organization.
3. Define permitted organization-level actions.
4. Send a secure, time-limited invitation.
5. Allow the invited user to register or sign in.
6. Verify the invitation and email identity.
7. Create the organization membership.

Organization Admins should only access organizations explicitly assigned to them.

They may be permitted to:

- Manage brand information.
- Upload media.
- Review generated content.
- Approve or reject publications.
- Manage publishing schedules.
- View organization-specific analytics.
- Pause automation for their organization.

They must not access unrelated organizations, workspace-wide billing or platform administration.

Allow authorized Workspace Admins to revoke organization memberships.

## 34.7 Centralized Role-Based Access Control

Implement role-based access control using trusted database records and server-side authorization.

Maintain appropriate records for:

- User profiles.
- Platform administrator assignments.
- Workspaces.
- Workspace memberships.
- Organizations.
- Organization memberships.
- Invitation records.
- Role permissions.
- Account restrictions.
- Subscription entitlements.
- Connected social accounts.

A user may have memberships in multiple authorized organizations.

Determine permissions according to the selected workspace and organization rather than relying exclusively on one global customer role.

Never trust frontend role declarations or user-editable metadata as the source of administrative privileges.

## 34.8 Subscription-Based Access

Authentication and subscription activation must remain separate.

Customers may successfully authenticate even when a subscription is awaiting payment, expired or otherwise inactive, subject to account-level restrictions.

However, paid functionality must be available only when the customer has valid subscription entitlements.

Check:

- User account status.
- Workspace status.
- Organization status.
- Subscription status.
- Social-account status.
- Applicable feature restrictions.
- Remaining usage allowance.

Apply these checks to API requests and automated background jobs.

## 34.9 Instagram Authorization

Instagram authorization must remain independent of application authentication.

A customer must be able to register using one email address and connect multiple authorized Instagram professional accounts.

Use Meta's official authorization and API integration.

Requirements:

- Account-specific authorization.
- Secure OAuth callback validation.
- Encrypted server-side access-token storage.
- Connection health monitoring.
- Reconnection workflow.
- Token lifecycle management.
- Revocation handling.
- Account-specific publishing permissions.

Never collect or store Instagram passwords.

Prevent users from connecting more Instagram accounts than their subscription permits.

## 34.10 Administrative Account Restrictions

Super Admin must be able to:

- Activate user accounts.
- Suspend user accounts.
- Restore suspended accounts.
- Restrict specific capabilities.
- Disable workspaces.
- Disable organizations.
- Revoke administrative permissions.
- Pause automated publishing.
- Stop chargeable AI generation.
- Modify subscription entitlements.

Enforce restrictions against existing authenticated sessions, not merely future login attempts.

Critical authorization decisions should check current trusted account and membership information so outdated session claims cannot bypass new restrictions.

## 34.11 Security Requirements

Implement:

- Supabase Row Level Security.
- Strict tenant isolation.
- Server-side authorization.
- Secure session management.
- Secure password recovery.
- Email verification.
- OAuth callback allowlists.
- Appropriate session expiration.
- Rate limiting.
- Session revocation.
- Audited administrative operations.
- Secure invitation tokens.
- Protection against privilege escalation.
- Protection against cross-organization data access.
- Secure handling of authentication secrets.

Keep administrative and customer application sessions appropriately isolated.

Do not expose Supabase service-role keys, social media tokens or administrative secrets to the browser.

Never rely on hidden frontend buttons or administrative URLs as security controls.

## 34.12 Post-Login Routing

Automatically route users to the appropriate dashboard after successful authentication:

- Super Admin → Administrative dashboard.
- Individual customer → Individual business dashboard.
- Agency customer → Agency overview.
- Invited Organization Admin → Assigned organization dashboard.
- Customer awaiting payment → Subscription activation page.
- Expired subscription → Renewal page with permitted historical access.

Users with multiple authorized memberships should be able to select their workspace or organization without logging out.

## 34.13 Authentication Acceptance Tests

Verify that:

- Public users cannot register as Super Admin.
- Ordinary customers cannot access administrative APIs.
- Administrators cannot bypass mandatory multi-factor authentication.
- Individual customers can upgrade to agency plans without registering again.
- Agency users can manage multiple organizations.
- Invited Organization Admins can access only assigned organizations.
- Membership revocation removes access.
- Suspended users cannot bypass restrictions through existing sessions.
- Expired subscriptions cannot generate paid content or publish automatically.
- Instagram connections remain independent of application login.
- Subscription account limits cannot be bypassed.
- No customer can access another customer's private data.
- Password recovery and email verification work correctly.
- No sensitive credentials appear in frontend code or logs.

## 34.14 Final Architecture Instruction

Maintain one authentication provider, one shared backend, one database and separate customer and administrative application interfaces.

Use authorization roles to determine access permissions and subscription entitlements to determine commercial capabilities.

Consolidate this section with all previous requirements and treat it as the authoritative specification for authentication, role management, account access and authorization.

Prioritize security, simplicity, scalability and minimal infrastructure cost without compromising tenant isolation.
