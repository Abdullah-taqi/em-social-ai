#!/usr/bin/env bash
# Usage: PGHOST=... PGUSER=... ./run.sh   (creates and drops a scratch database)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; db="emsocial_test_$$"
createdb "$db"; trap 'dropdb --if-exists "$db"' EXIT
psql -q -X -v ON_ERROR_STOP=1 -d "$db" -f "$here/00_local_supabase_shim.sql" -f "$here/../migrations/0001_foundation.sql" -f "$here/../migrations/0002_security_and_rules.sql" -f "$here/../migrations/0003_accounts.sql" -f "$here/../migrations/0004_phase0_token.sql" -f "$here/../migrations/0005_content_drafts.sql" -f "$here/../migrations/0006_instagram_connect.sql" -f "$here/../migrations/0007_failed_posts.sql" -f "$here/../migrations/0008_media_library.sql" -f "$here/../migrations/0009_post_now.sql" -f "$here/../migrations/0010_schedule_post.sql" -f "$here/../migrations/0011_admin_management.sql" -f "$here/../migrations/0012_workspace_plans.sql" -f "$here/../migrations/0013_plan_requests.sql" -f "$here/../migrations/0014_brand_instructions.sql" -f "$here/../migrations/0015_alerts.sql" -f "$here/../migrations/0016_ai_writing.sql" -f "$here/../migrations/0017_business_tagline.sql" -f "$here/../migrations/0018_theme_colour.sql" -f "$here/../migrations/0019_taste.sql" -f "$here/../migrations/0020_weekly_plan.sql" -f "$here/../migrations/0021_sample_business.sql" -f "$here/../migrations/0022_brand_kit.sql" -f "$here/../migrations/0023_weekly_week.sql" -f "$here/../migrations/0024_connect_return.sql"
psql -q -X -d "$db" -f "$here/01_rules_test.sql" 2>&1 | grep -v '^ *$' | sed 's/.*NOTICE:  //' | grep -Ev '^ (ok|throws|a1_item|late)|^-+$|^\(1 row\)$' 
for i in $(seq 1 25); do
  psql -q -X -At -d "$db" -c "select outcome from private.reserve_usage('p$i','a0000000-0000-0000-0000-000000000001',null,'ai_images',1,'image',1)" &
done | sort | uniq -c
echo "Expected above: 5 reserved, 20 limit_reached (25 simultaneous requests, limit 5)"
fails=$(psql -X -At -d "$db" -c "select count(*) from t.results where not ok"); over=$(psql -X -At -d "$db" -c "select reserved from usage_allowances")
[ "$fails" = 0 ] && [ "$over" = 5 ] && echo "ALL PASSED" || { echo "FAILED"; exit 1; }
