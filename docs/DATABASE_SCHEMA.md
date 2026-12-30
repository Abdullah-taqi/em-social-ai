# Database

The schema is real SQL in `supabase/migrations/`. It is tested on PostgreSQL 16 with a small stand-in for Supabase sign-in, not yet on a Supabase project.

Run the tests: `PGHOST=... PGUSER=... npm run test:db`. Result on 29 December 2026: 47 of 47 rules passed, and 25 simultaneous requests against a limit of 5 allowed exactly 5.

```mermaid
erDiagram
  workspaces ||--o{ organizations : has
  workspaces ||--o{ workspace_members : "Agency Admin"
  organizations ||--o{ organization_members : "Organization Admin"
  organizations ||--|| subscriptions : has
  organizations ||--o{ media_assets : owns
  organizations ||--o{ audience_profiles : owns
  organizations ||--o{ social_connections : authorises
  social_connections ||--o{ social_accounts : gives
  social_accounts ||--|| automation_settings : has
  social_accounts ||--o{ weekly_cycles : plans
  weekly_cycles ||--o{ content_items : contains
  content_items ||--o{ content_versions : has
  content_versions ||--o{ content_assets : uses
  content_items ||--o{ publish_attempts : has
  content_items ||--o{ post_metrics : earns
```

## Tables

| Group | Tables | Purpose |
|---|---|---|
| Platform | `platform_admins`, `platform_settings`, `ai_models`, `platform_capabilities` | Admins, global switches, model choice, what Instagram supports |
| People | `profiles`, `workspaces`, `workspace_members`, `organizations`, `organization_members`, `invitations` | Who can see what |
| Brand | `brand_profiles`, `master_instruction_versions`, `brand_preferences`, `audience_profiles`, `products` | Brand memory. Products hold verified facts |
| Media | `media_assets` | Photos, videos, logos, references, audio and finished pictures |
| Instagram | `social_connections`, `private.connection_credentials`, `social_accounts` | Encrypted tokens sit in a schema the app cannot read |
| Content | `automation_settings`, `weekly_cycles`, `templates`, `content_items`, `content_versions`, `content_assets`, `content_feedback` | Plans, posts, versions, approvals |
| Publishing | `publish_attempts`, `post_metrics`, `account_metrics` | What was sent and how it did |
| Commercial | `plans`, `subscriptions`, `subscription_addons`, `discount_tiers`, `invoices`, `invoice_lines`, `feature_controls` | Plans, prices, switches |
| Usage | `usage_allowances`, `spend_budgets`, `usage_ledger` | Customer allowance, internal caps, true cost |
| Operations | `notifications`, `assistant_actions`, `support_requests`, `audit_logs`, `webhook_events`, `data_requests` | Messages, logs, compliance |

pg-boss creates its own queue tables. Weekly reports are stored on the weekly cycle.

## Rules the database itself enforces

| Rule | How |
|---|---|
| No access across businesses | Row security on every table |
| No links across businesses | Foreign keys include the organization ID, so even faulty server code fails |
| Unapproved content cannot be queued | `approval_required` check compares approved and current version |
| Edit withdraws approval; time change does not | `save_content_version`, `reschedule_content` |
| One open or successful publish attempt per post | `one_live_attempt` unique index |
| One live organization per Instagram account | `social_accounts_one_owner` unique index |
| One subscription per organization, one invoice per period | Unique constraints |
| Allowance never exceeded, retry never charged twice | `within_limit` check, unique idempotency key, row locks |
| "Off" at any level wins | `feature_enabled` |

Prices use whole paise, AI cost uses millionths of a dollar, times use UTC. A missing metric is `null`, never `0`.

Indexes cover due posts, calendar by organization, membership lookups, recent usage, notifications and audit. Add more only for a slow query that has been measured.

**Still to decide in Phase 1:** how long to keep audit logs, webhook payloads and unused rendered pictures.
