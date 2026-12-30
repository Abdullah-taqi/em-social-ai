
# 33. SUPER ADMIN PANEL AND FINAL SUBSCRIPTION ARCHITECTURE

Implement a centralized Super Admin panel and flexible subscription management system for EM Social AI.

Our initial business model will use manually collected payments. Do not integrate Razorpay, Stripe, PhonePe or any other payment gateway during the initial launch.

The architecture must remain compatible with automated payment gateway integration in the future.

## 33.1 Application Architecture

Use one shared backend and database for the entire SaaS platform.

Support separate frontend access through:

- Main website: `yourdomain.com`
- Customer application: `app.yourdomain.com`
- Administrative application: `admin.yourdomain.com`

The Super Admin panel must share the core backend and database while maintaining strictly separate routes, authentication requirements and authorization policies.

Do not create separate databases or duplicate business logic unnecessarily.

## 33.2 Account Types

Support three administrative roles:

1. Super Admin
2. Workspace Admin
3. Organization Admin

A Workspace Admin may be an individual business owner, entrepreneur, freelancer or marketing agency.

Do not create separate authentication systems for individual and agency users.

Use one unified account architecture, with subscription entitlements determining the number of permitted organizations, social accounts and available features.

An individual customer should see a simplified dashboard.

Agency customers should see a consolidated multi-organization dashboard.

## 33.3 Subscription Plans

Create the following configurable initial subscription plans:

| Plan | Instagram accounts | Monthly price | Annual price |
|---|---:|---:|---:|
| EM Solo | 1 | ₹999 | ₹9,999 |
| EM Agency 5 | 5 | ₹3,999 | ₹39,999 |
| EM Agency 10 | 10 | ₹7,499 | ₹74,999 |
| EM Agency 15 | 15 | ₹10,499 | ₹1,04,999 |
| EM Agency 20 | 20 | ₹12,999 | ₹1,29,999 |
| EM Enterprise | Custom | Custom | Custom |

EM Solo customers must be allowed to purchase up to three additional Instagram account slots.

Proposed pricing for each additional account:

- Monthly: ₹899
- Annually: ₹8,999

This allows an EM Solo customer to manage up to four Instagram accounts before upgrading to an agency plan.

Each account slot may belong to a different organization or the same organization.

Agency customers requiring more than 20 Instagram accounts should receive a configurable enterprise subscription or individually priced additional account slots.

All prices and limits are preliminary and must be editable through the Super Admin panel.

Do not hardcode subscription prices or account allowances.

## 33.4 Plan Entitlements

Every subscription plan must have configurable entitlements for:

- Number of connected Instagram accounts
- Number of organizations
- Number of organization administrators
- Monthly feed-post allowance
- Monthly Story allowance
- Monthly Reel allowance
- Premium AI image generations
- Premium AI video generations
- Music and voiceover allowances
- Media storage
- Automatic publishing
- Analytics
- Agency dashboard access
- Additional future features

Account-slot allowances are separate from content-generation allowances.

Define clearly whether usage limits apply per account, per organization or across the entire workspace.

Prevent one agency organization from unintentionally consuming the entire agency's AI allowance by supporting organization-level allocation limits.

All entitlements must be enforced on the server.

## 33.5 Customer Registration and Plan Selection

The customer registration workflow should be:

1. Register using email or Google sign-in.
2. Verify the account.
3. Select a subscription plan.
4. Select monthly or annual billing.
5. View payment instructions.
6. Submit an optional payment reference or payment confirmation.
7. Wait for administrator verification.
8. Receive activation confirmation.
9. Begin business onboarding.

Allow the administrator to assign a limited trial or complimentary plan.

A submitted payment reference or screenshot must not automatically activate a subscription.

Payment must be independently verified by an authorized administrator.

## 33.6 Manual Subscription Activation

The Super Admin must be able to select any customer and manually activate a subscription.

The activation form should include:

- Customer
- Subscription plan
- Billing period
- Standard price
- Custom agreed price
- Amount received
- Currency
- Payment method
- Payment reference
- Payment date
- Subscription start date
- Subscription expiry date
- Number of permitted Instagram accounts
- Additional account slots
- AI usage allowance
- Discount
- Complimentary period
- Internal notes

Calculate the expiry date automatically according to the selected monthly or annual billing period.

Allow the administrator to override dates when necessary.

Monthly subscriptions should use one calendar month. Annual subscriptions should use twelve calendar months, with consistent handling of end-of-month dates.

Support future activation dates.

Record who activated the subscription and when.

## 33.7 Subscription Statuses

Maintain separate subscription, user-account and social-account statuses.

Subscription statuses:

- No active plan
- Awaiting payment
- Awaiting verification
- Trial
- Active
- Renewal due
- Expired
- Paused
- Cancelled

User-account statuses:

- Active
- Inactive
- Suspended
- Restricted
- Disabled

Social-account statuses:

- Connected
- Disconnected
- Reconnection required
- Publishing paused
- Restricted

Do not combine all these states into a single active/inactive field.

## 33.8 Subscription Renewal

Automatically send renewal notifications at configurable intervals.

Suggested defaults:

- Seven days before expiry
- Three days before expiry
- One day before expiry
- On the expiry date

Provide notifications through email and the customer dashboard.

When a customer pays for renewal before expiry, extend the existing subscription rather than wasting the remaining validity period.

The administrator should be able to manually renew, extend, pause, upgrade or downgrade a subscription.

Prevent duplicate renewal records and overlapping subscription periods.

No recurring payment should be automatically collected during the initial manual-billing phase.

## 33.9 Expired Subscription Behaviour

When a subscription expires:

- Pause automated publishing.
- Stop new paid AI generation.
- Prevent additional social-account connections.
- Retain existing organization information.
- Retain media, drafts and historical analytics according to the retention policy.
- Show a clear renewal notification.
- Allow appropriate account and data-export access.

Provide an optional, configurable grace period.

Do not delete customer data merely because a subscription expires.

When the subscription is reactivated, do not automatically publish overdue posts. Review or reschedule them first.

## 33.10 Upgrade and Downgrade Management

Customers should be able to request:

- Plan upgrades
- Plan downgrades
- Additional Instagram account slots
- Annual billing
- Additional AI credits

The administrator must be able to approve these changes manually.

For upgrades, display a suggested prorated amount based on the remaining subscription period, but allow the administrator to confirm or override it.

For downgrades, preserve existing business information and require the customer or administrator to resolve any account-capacity conflicts.

Do not automatically disconnect or delete Instagram accounts without clear authorization.

## 33.11 Super Admin Dashboard

The administrative overview should display:

- Total registered users
- Active users
- Inactive users
- Suspended users
- Trial customers
- Paying customers
- Expired subscriptions
- Pending payment verifications
- Active individual subscriptions
- Active agency subscriptions
- Total organizations
- Connected Instagram accounts
- Scheduled publications
- Successful publications
- Failed publications
- AI consumption
- Estimated operational costs
- Monthly recurring revenue
- Annual subscription revenue
- Upcoming renewals

Distinguish actual cash received from recognized monthly recurring revenue.

For annual subscriptions, calculate normalized monthly recurring revenue using the annual subscription value divided by twelve.

## 33.12 Super Admin Navigation

Create the following administrative sections:

1. Overview
2. Customers
3. Organizations
4. Social Accounts
5. Subscriptions
6. Plans and Pricing
7. Payments
8. AI Usage and Costs
9. Publishing and Automation
10. Feature Controls
11. Support
12. System Settings
13. Audit Logs

Keep the interface clean, searchable and suitable for non-technical administrators.

## 33.13 Customer Management

The administrator must be able to:

- Search customers by name, email, organization or account ID.
- Filter active, inactive, suspended and expired customers.
- View customer registration information.
- View assigned subscriptions.
- View subscription history.
- View payment history.
- View allocated account slots.
- View connected-account count.
- View AI usage.
- Activate a customer.
- Suspend a customer.
- Restrict a customer.
- Reinstate a customer.
- Assign a custom plan.
- Increase or decrease account capacity.
- Extend subscription validity.
- Add complimentary credits.
- Pause automatic publishing.
- Disable chargeable AI operations.

Provide a reason field for important administrative actions.

Require confirmation for potentially disruptive operations.

## 33.14 Plans and Pricing Management

Create a configurable plan editor.

The Super Admin should be able to:

- Create new subscription plans.
- Edit plan names.
- Edit descriptions.
- Set monthly prices.
- Set annual prices.
- Configure additional account pricing.
- Configure content allowances.
- Configure storage limits.
- Configure AI allowances.
- Enable or disable features.
- Create custom customer plans.
- Create promotional discounts.
- Set trial durations.
- Activate or deactivate plans.
- Control which plans appear on the public website.

Changing the public price of a plan must not silently change existing customer agreements.

Maintain plan versions or subscription-specific price snapshots.

## 33.15 Manual Payment Management

Maintain an independent payment ledger.

Each payment record should include:

- Payment ID
- Customer ID
- Subscription ID
- Amount
- Currency
- Payment method
- Payment reference
- Payment date
- Verification status
- Verified by
- Verification date
- Billing period
- Notes

Supported payment methods may include:

- UPI
- Bank transfer
- Cash
- Cheque
- Other manually received payments

Allow the administrator to mark payments as verified, rejected or refunded.

Payment records must remain available for historical reporting and reconciliation.

Generate a payment acknowledgment or receipt when appropriate.

Keep applicable taxes, invoice requirements and financial rules configurable.

Do not store unnecessary banking information or payment credentials.

## 33.16 Feature Control System

Create a centralized feature-control system at five levels:

1. Platform
2. Subscription plan
3. Workspace
4. Organization
5. Social account

Allow Super Admin to enable, disable or restrict features such as:

- AI text generation
- Image generation
- Reel generation
- Stories
- Carousels
- Music generation
- Voiceovers
- Content scheduling
- Automatic publishing
- Analytics
- Media uploads
- Premium creative generation
- Agency functionality
- Future social platform integrations

Higher-level restrictions must always override lower-level permissions.

Enforce all controls at the backend and background-job level.

For example, if Super Admin disables automatic publishing for an organization, scheduled background jobs must also respect the restriction.

## 33.17 AI Usage and Profitability

Track the cost of each customer and subscription.

The administrator should be able to see:

- Subscription revenue
- AI text costs
- AI image costs
- Video-processing costs
- Audio-generation costs
- Media-storage costs
- Allocated infrastructure costs
- Estimated contribution margin
- Remaining usage allowance

Support manual adjustment of AI credit limits without requiring a subscription-plan change.

Maintain global AI spending limits and emergency controls.

Do not offer genuinely unlimited premium AI generation unless sustainable unit economics have been established.

## 33.18 Administrative Security

Protect the Super Admin panel using:

- Strict role-based access control
- Multi-factor authentication
- Server-side authorization
- Secure sessions
- Database access policies
- Administrative audit logs
- Rate limiting
- Session expiration
- Confirmation for destructive operations

Do not allow ordinary users to register as Super Admin.

Do not implement Super Admin access merely by hiding frontend navigation.

Private customer data, OAuth tokens and API credentials must not be exposed through ordinary administrative views.

## 33.19 Database Requirements

Extend the existing architecture with appropriate tables for:

- Subscription plans
- Plan versions
- Subscription entitlements
- Customer subscriptions
- Additional account slots
- Manual payments
- Subscription change requests
- Feature flags
- Subscription activity history
- Administrative audit logs

Integrate these with existing workspace, organization, social-account and usage-ledger records.

Do not rebuild or duplicate the existing backend.

Use a single source of truth for authorization, account capacity, subscriptions and feature availability.

## 33.20 Implementation Priority

Implement the subscription entitlement and administrative architecture early enough that all customer functionality respects the selected plan.

For the initial launch, prioritize:

1. Customer management
2. Plan configuration
3. Manual payment verification
4. Manual activation and renewal
5. Account-slot enforcement
6. AI usage enforcement
7. Suspension and reactivation
8. Administrative reporting
9. Feature controls
10. Audit logs

Defer automated payment collection and advanced accounting integrations until the commercial business model has been validated.

## 33.21 Final Acceptance Criteria

Verify that:

- Super Admin can create and modify subscription plans.
- A customer can register and request a plan.
- Manual payment can be recorded and verified.
- Monthly and annual subscriptions can be activated.
- Account capacity is correctly enforced.
- Individual customers can add additional Instagram account slots.
- Agency customers can manage multiple organizations.
- Customers can upgrade without losing existing data.
- Expired subscriptions stop automated publishing.
- Administrators can suspend and reactivate accounts.
- Feature restrictions cannot be bypassed.
- AI limits are enforced.
- Payment and subscription history remain accurate.
- Administrative actions are audited.
- No payment gateway is required for the complete initial workflow.
- Customer and Super Admin interfaces remain secure and independent.

## 33.22 Final Instruction

This section supersedes earlier instructions regarding organization-wise subscriptions, payment gateway integration and agency pricing.

Preserve the existing multi-tenant architecture and independent organization management.

The final commercial model must use workspace-level subscriptions with configurable social-account capacity, organization-level usage allocation and manual administrative activation.

Keep all pricing, account limits, feature entitlements and billing policies configurable so we can refine the business model without rebuilding the application.
