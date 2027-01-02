\set ON_ERROR_STOP on
\set QUIET on
create schema t;
create table t.results(n int generated always as identity, name text, ok boolean);
create function t.ok(b boolean, name text) returns void language plpgsql security definer as $$
begin insert into t.results(name, ok) values (name, coalesce(b,false)); raise notice '%  %', case when b then 'PASS' else 'FAIL' end, name; end $$;
create function t.throws(q text, name text) returns void language plpgsql as $$
begin execute q; perform t.ok(false, name); exception when others then perform t.ok(true, name||'  ['||left(sqlerrm,90)||']'); end $$;
grant usage on schema t to public; grant execute on all functions in schema t to public;

-- Two agencies; agency 1 has two businesses, one with an invited client
insert into auth.users select ('00000000-0000-0000-0000-00000000000'||i)::uuid, 'u'||i||'@example.test' from generate_series(1,3) i;
insert into profiles(id) select id from auth.users;
insert into workspaces(id,name) values ('10000000-0000-0000-0000-000000000001','Agency 1'),('10000000-0000-0000-0000-000000000002','Agency 2');
insert into workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002');
insert into organizations(id,workspace_id,name) values
 ('a0000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','A1'),
 ('a0000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','A2'),
 ('b0000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','B1');
insert into organization_members values ('a0000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003');
insert into plans(id,code,name,price_paise,limits,features) values ('c0000000-0000-0000-0000-000000000001','test','Test',49900,'{}','{publishing,reels}');
insert into subscriptions(organization_id,plan_id,price_paise,status) select id,'c0000000-0000-0000-0000-000000000001',49900,'active' from organizations;   -- old per-business table, kept for its access rules
delete from workspace_subscriptions;   -- the automatic trial; the tests use their own plan
insert into workspace_subscriptions(workspace_id,plan_id,billing_period,status,starts_at,expires_at,limits,features)
 select id,'c0000000-0000-0000-0000-000000000001','monthly','active',now()-interval '1 day',now()+interval '30 days','{"instagram_accounts":3}','{publishing,reels}' from workspaces;
insert into social_connections(organization_id) select id from organizations;
insert into social_accounts(id,organization_id,connection_id,external_id,username)
 select gen_random_uuid(), organization_id, id, 'ig-'||organization_id, 'user' from social_connections;
insert into products(id,organization_id,name) values ('e0000000-0000-0000-0000-0000000000b1','b0000000-0000-0000-0000-000000000001','B product');
insert into media_assets(id,organization_id,media_type,storage_key,mime,bytes,sha256) values
 ('f0000000-0000-0000-0000-0000000000b1','b0000000-0000-0000-0000-000000000001','image','b/1','image/jpeg',10,'x');
create function t.item(o uuid, at timestamptz) returns uuid language plpgsql security definer as $$
declare i uuid; begin
 insert into content_items(organization_id,social_account_id,format,status,scheduled_at)
  select o, id,'image','pending_approval',at from social_accounts where organization_id=o returning id into i;
 insert into content_versions(organization_id,content_item_id,version,caption) values (o,i,1,'v1'); return i; end $$;
select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '1 day') as a1_item \gset
select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '2 day') as a1_item2 \gset
select t.item('b0000000-0000-0000-0000-000000000001', now()+interval '1 day') as b_item \gset

-- Isolation
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.ok((select count(*)=2 from organizations),'Agency owner sees only their own two businesses');
select t.ok((select count(*)=0 from products),'Agency 1 cannot see agency 2 products');
select t.ok((select count(*)=0 from media_assets),'Agency 1 cannot see agency 2 media');
select t.throws($$insert into products(organization_id,name) values ('b0000000-0000-0000-0000-000000000001','x')$$,'Cannot write into another agency');
select t.throws('select * from private.connection_credentials','Signed-in user cannot read Instagram credentials');
select t.throws('select * from usage_ledger','Signed-in user cannot read internal costs');
select t.throws($$update organizations set status='active'$$,'Customer cannot lift a suspension');
select t.throws($$update content_items set status='scheduled'$$,'Customer cannot bypass approval by direct update');
select t.throws($$select private.reserve_usage('k','a0000000-0000-0000-0000-000000000001',null,'posts',1,'x',0)$$,'Customer cannot call internal usage functions');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000003';
select t.ok((select count(*)=1 from organizations),'Invited business owner sees only their business');
select t.ok((select count(*)=0 from subscriptions),'Invited business owner cannot see pricing by default');
select t.ok((select count(*)=2 from content_items),'Invited business owner sees their content');
reset role;
update organization_members set can_view_billing=true;
set role authenticated;
select t.ok((select count(*)=1 from subscriptions),'Billing access works once delegated');
reset role; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002'; set role authenticated;
select t.ok((select count(*)=1 and min(workspace_id::text)='10000000-0000-0000-0000-000000000002' from workspace_subscriptions),'Isolation: a workspace sees only its own plan');
select t.throws($$select 1 from manual_payments$$,'Isolation: customers cannot read the payment ledger');
select t.throws($$insert into workspace_subscriptions(workspace_id,plan_id,billing_period,status,starts_at,expires_at) values ('10000000-0000-0000-0000-000000000002','c0000000-0000-0000-0000-000000000001','monthly','active',now(),now()+interval '1 day') on conflict (workspace_id) do update set status='active'$$,'Isolation: customers cannot give themselves a plan');
reset role; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000003'; set role authenticated;
reset role; update profiles set status='suspended' where id='00000000-0000-0000-0000-000000000003'; set role authenticated;
select t.ok((select count(*)=0 from organizations),'Suspended user loses access');
reset role;
select t.throws(format($$insert into content_assets values ('a0000000-0000-0000-0000-000000000001',%L,1,0,'f0000000-0000-0000-0000-0000000000b1')$$,:'a1_item'),'Another business''s photo cannot be attached, even by server code');
select t.throws($$insert into content_items(organization_id,product_id,format) values ('a0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-0000000000b1','image')$$,'Another business''s product cannot be linked');
select t.throws($$insert into social_accounts(organization_id,connection_id,external_id,username) select organization_id,id,'ig-b0000000-0000-0000-0000-000000000001','dup' from social_connections limit 1$$,'Same Instagram account cannot be live in two businesses');

-- Approval
select t.throws(format($$update content_items set status='scheduled' where id=%L$$,:'a1_item'),'Database refuses to schedule unapproved content');
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.ok((select count(*)=2 from approve_content(array[:'a1_item',:'a1_item2',:'b_item']::uuid[],'{1,1,1}')),'Approve-all approves own posts and ignores another agency''s');
select t.ok((select status='scheduled' from content_items where id=:'a1_item'),'Approved post enters the queue');
select t.ok(save_content_version(:'a1_item',1,'h','new caption','c','{}','{}')=2,'Edit creates version 2');
select t.ok((select status='pending_approval' and approved_version is null from content_items where id=:'a1_item'),'Edit after approval requires approval again');
select t.ok((select count(*)=0 from approve_content(array[:'a1_item']::uuid[],'{1}')),'Approving a stale version does nothing');
select t.throws(format($$select save_content_version(%L,1,'','','','{}','{}')$$,:'a1_item'),'Two people editing cannot overwrite each other');
select t.ok(reschedule_content(:'a1_item2',now()+interval '3 day')='scheduled','Changing only the time keeps approval');
select t.ok(reject_content(:'a1_item','poor_caption'),'Post can be rejected with a reason');
reset role;

-- Publishing
update content_items set scheduled_at=now()-interval '5 min' where id=:'a1_item2';
update workspaces set publishing_paused=true where name='Agency 1';
select t.ok((select count(*)=0 from private.claim_due()),'Emergency pause stops due posts');
update workspaces set publishing_paused=false;
update social_connections set status='revoked' where organization_id='a0000000-0000-0000-0000-000000000001';
select t.ok((select count(*)=0 from private.claim_due()),'Revoked Instagram access stops due posts');
update social_connections set status='active';
insert into feature_controls(scope,feature,enabled) values ('platform','publishing',false);
insert into feature_controls(scope,scope_id,feature,enabled) values ('organization','a0000000-0000-0000-0000-000000000001','publishing',true);
select t.ok((select count(*)=0 from private.claim_due()),'Lower level cannot override a platform-wide switch-off');
delete from feature_controls;
update organizations set status='suspended' where name='A1';
select t.ok((select count(*)=0 from private.claim_due()),'Suspended business does not publish');
update organizations set status='active' where name='A1';
select t.ok((select count(*)=1 from private.claim_due()),'Due approved post is claimed');
select t.ok((select count(*)=0 from private.claim_due()),'A claimed post cannot be claimed twice');
update publish_attempts set state='uncertain'; update content_items set status='failed' where id=:'a1_item2';
select t.throws(format($$insert into publish_attempts(organization_id,content_item_id) values ('a0000000-0000-0000-0000-000000000001',%L)$$,:'a1_item2'),'Uncertain result blocks a second publish');
select t.item('a0000000-0000-0000-0000-000000000001', now()-interval '3 hour') as late \gset
update content_items set approved_version=1,status='scheduled' where id=:'late';
select t.ok((select count(*)=0 from private.claim_due()),'Missed post is not published late');
select private.flag_overdue() as flagged \gset
select t.ok(:flagged=1 and (select status='needs_review' from content_items where id=:'late'),'Missed post goes to review instead');
select t.ok((select count(*)=0 from content_items where status in ('scheduled','publishing') and id=:'a1_item'),'Rejected post never re-enters the queue');

-- Usage
insert into usage_allowances values ('a0000000-0000-0000-0000-000000000001','ai_images',date_trunc('month',current_date),2);
insert into spend_budgets(scope,period,period_start,limit_micros) values ('platform','month',date_trunc('month',current_date),50000);
create function t.res(k text, est bigint default 20000) returns text language sql as $$ select outcome from private.reserve_usage(k,'a0000000-0000-0000-0000-000000000001',null,'ai_images',1,'image',est) $$;
select t.ok(t.res('k1')='reserved','Usage reserved');
select t.ok(t.res('k1')='duplicate','Retry of the same operation is not charged again');
select t.ok(t.res('big',40000)='budget_reached','Platform spending cap stops generation');
select t.ok((select reserved=1 from usage_allowances),'Refused request leaves the allowance untouched');
select t.ok(t.res('k2')='reserved' and t.res('k3',1)='limit_reached','Plan limit is enforced');
select t.ok((select private.settle_usage(id,false,0) from usage_ledger where idempotency_key='k2'),'Failed generation settles');
select t.ok((select reserved=1 and used=0 from usage_allowances),'Failed generation returns the allowance');
select t.ok((select private.settle_usage(id,true,33600) from usage_ledger where idempotency_key='k1') and not (select private.settle_usage(id,true,33600) from usage_ledger where idempotency_key='k1'),'Settling twice counts once');
select t.ok((select used_micros=33600 and reserved_micros=0 from spend_budgets),'Actual cost is recorded');
update platform_settings set paid_ai_paused=true;
select t.ok(t.res('k9')='paused','Global AI off-switch works');
update platform_settings set paid_ai_paused=false;
-- Hand-written posts (migration 0005)
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select t.throws($$select public.create_draft('a0000000-0000-0000-0000-000000000001','image','h','c','','{}',null,false)$$,'Another agency cannot write a post into this business');
select t.ok(public.submit_content(:'a1_item') = false and public.delete_draft(:'a1_item') = false,'Another agency cannot submit or delete these posts');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.throws($$select public.create_draft('a0000000-0000-0000-0000-000000000001','video','h','c','','{}',null,false)$$,'An unknown post type is refused');
select t.throws($$select public.create_draft('a0000000-0000-0000-0000-000000000001','image','h',repeat('x',2201),'','{}',null,false)$$,'A caption over 2,200 characters is refused');
select t.throws($$select public.create_draft('a0000000-0000-0000-0000-000000000001','image','h','c','','{}',now() - interval '1 hour',false)$$,'A post in the past is refused');
select public.create_draft('a0000000-0000-0000-0000-000000000001','image','h','c','','{}',null,false) as d1 \gset
select t.ok((select status = 'draft' and current_version = 1 and approved_version is null from content_items where id = :'d1'),'A new hand-written post starts as a draft');
select t.ok(public.submit_content(:'d1') and not public.submit_content(:'d1'),'A draft can be sent for approval once');
reset role; update content_items set status = 'draft' where id = :'d1'; set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.ok(public.delete_draft(:'d1'),'A draft can be deleted');
select t.ok(not exists (select 1 from content_versions where content_item_id = :'d1'),'Its versions go with it');
reset role; select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '3 day') as w1 \gset
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.ok(public.delete_draft(:'w1') = false,'A post waiting for approval cannot be deleted');
reset role;
select t.ok((select bool_and(rowsecurity) from pg_tables where schemaname in ('public','private')),'Every table has row level security on');
insert into phase0_token(id,account_id,username,ciphertext) values (1,'1','x','y');
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.throws($$select * from phase0_token$$,'Signed-in users cannot read the Phase 0 token');
select t.throws($$update phase0_token set username='z'$$,'Signed-in users cannot change the Phase 0 token');
reset role; set role anon;
select t.throws($$select * from phase0_token$$,'Anonymous visitors cannot read the Phase 0 token');
reset role; delete from phase0_token;
-- Media library (migration 0008)
insert into media_assets(id,organization_id,purpose,media_type,storage_key,mime,bytes,sha256,status,width,height) values
  ('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','library','image','k/1','image/jpeg',10,'s1','ready',1000,1000),
  ('f0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001','library','video','k/2','video/mp4',10,'s2','ready',720,1280),
  ('f0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000002','library','image','k/3','image/jpeg',10,'s3','ready',1000,1000),
  ('f0000000-0000-0000-0000-000000000004','b0000000-0000-0000-0000-000000000001','library','image','k/4','image/jpeg',10,'s4','ready',1000,1000);
insert into private.media_blobs(asset_id,organization_id,data) values ('f0000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','\x00');
select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '4 day') as m1 \gset
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.throws($$select * from private.media_blobs$$,'Signed-in users cannot read stored files directly');
select t.throws($$insert into private.media_blobs(asset_id,organization_id,data) values ('f0000000-0000-0000-0000-000000000002','a0000000-0000-0000-0000-000000000001','\x01')$$,'Signed-in users cannot write stored files');
select t.throws($$update media_assets set status='ready'$$,'Signed-in users cannot change media records directly');
select t.throws(format($$select public.set_content_media(%L, 1, '{f0000000-0000-0000-0000-000000000003}')$$, :'m1'),'Another business''s file cannot be put in a post');
select t.throws(format($$select public.set_content_media(%L, 1, '{f0000000-0000-0000-0000-000000000002}')$$, :'m1'),'A video cannot go in a photo post');
select t.throws(format($$select public.set_content_media(%L, 1, '{f0000000-0000-0000-0000-000000000001,f0000000-0000-0000-0000-000000000001}')$$, :'m1'),'The same file twice is refused');
select t.throws(format($$select public.set_content_media(%L, 7, '{f0000000-0000-0000-0000-000000000001}')$$, :'m1'),'A stale edit is refused');
select public.set_content_media(:'m1', 1, '{f0000000-0000-0000-0000-000000000001}') as mv \gset
select t.ok(:mv = 2 and (select current_version = 2 and approved_version is null from content_items where id = :'m1') and (select count(*) = 1 from content_assets where content_item_id = :'m1' and version = 2),'Changing media makes a new version and withdraws approval');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select t.throws(format($$select public.set_content_media(%L, 2, '{}')$$, :'m1'),'Another agency cannot change the media of this post');
select t.ok(not exists (select 1 from media_assets where organization_id::text like 'a0000000%') and exists (select 1 from media_assets where id = 'f0000000-0000-0000-0000-000000000004'),'Another agency sees only its own files');
reset role; delete from content_items where id = :'m1'; delete from media_assets where id::text like 'f0000000-%';
-- Post now (migration 0009)
reset role; select id as acc1 from social_accounts where organization_id = 'a0000000-0000-0000-0000-000000000001' \gset
select id as acc_b from social_accounts where organization_id = 'b0000000-0000-0000-0000-000000000001' \gset
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.create_draft('a0000000-0000-0000-0000-000000000001','image','h','c','','{}',now()+interval '2 day',true) as pn \gset
select t.throws(format($$select public.post_now(%L, 1, %L)$$, :'pn', :'acc1'),'A post that is not approved cannot be posted now');
select count(*) from public.approve_content(array[:'pn'::uuid], array[1]);
select t.ok((select social_account_id is null from content_items where id = :'pn'),'An approved post is not linked to any account, so it cannot go out on its own');
select t.throws(format($$select public.post_now(%L, 9, %L)$$, :'pn', :'acc1'),'A stale version cannot be posted now');
select t.throws(format($$select public.post_now(%L, 1, %L)$$, :'pn', :'acc_b'),'Another business''s account cannot be used');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select t.throws(format($$select public.post_now(%L, 1, %L)$$, :'pn', :'acc1'),'Another agency cannot post it');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
reset role; update organizations set publishing_paused = true where id = 'a0000000-0000-0000-0000-000000000001'; set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select t.throws(format($$select public.post_now(%L, 1, %L)$$, :'pn', :'acc1'),'A paused business cannot post now');
reset role; update organizations set publishing_paused = false where id = 'a0000000-0000-0000-0000-000000000001'; set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.post_now(:'pn', 1, :'acc1') as pnr \gset
select t.ok(:'pnr' = 'scheduled' and (select status = 'scheduled' and social_account_id = :'acc1' and scheduled_at <= now() from content_items where id = :'pn'),'Post now links the account and queues exactly that post');
select t.throws(format($$select public.post_now(%L, 1, %L)$$, :'pn', :'acc1'),'It cannot be queued twice');
reset role; delete from content_items where id = :'pn';
-- Learning likes and dislikes (migration 0019)
insert into media_assets(id,organization_id,purpose,media_type,storage_key,mime,bytes,sha256,status,width,height,design_meta) values
  ('f1000000-0000-0000-0000-000000000001','a0000000-0000-0000-0000-000000000001','library','image','k/d1','image/jpeg',10,'d1','ready',1080,1350,'{"festival":"diwali","look":"night","layout":"arch","format":"feed"}');
select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '5 day') as l1 \gset
select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '6 day') as l2 \gset
select t.item('a0000000-0000-0000-0000-000000000001', now()+interval '7 day') as l3 \gset
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.set_content_media(:'l1', 1, '{f1000000-0000-0000-0000-000000000001}') as lv1 \gset
select public.set_content_media(:'l2', 1, '{f1000000-0000-0000-0000-000000000001}') as lv2 \gset
select public.reject_content(:'l1', 'design_style', null); select public.reject_content(:'l2', 'wrong_time', null);
select t.ok((select dislikes = 1 and likes = 0 from taste_signals where organization_id = 'a0000000-0000-0000-0000-000000000001' and trait = 'look:night') and (select dislikes = 1 from taste_signals where trait = 'layout:arch' and organization_id = 'a0000000-0000-0000-0000-000000000001') and not exists (select 1 from taste_signals where trait like 'format:%' and dislikes > 0 and organization_id = 'a0000000-0000-0000-0000-000000000001'),'A design reason counts against the look and layout only; a timing reason counts against nothing');
select t.throws($$select public.set_taste_rule('a0000000-0000-0000-0000-000000000001','look:night','avoid')$$,'One rejection alone cannot become a rule');
select t.throws($$insert into taste_signals(organization_id, trait) values ('a0000000-0000-0000-0000-000000000001','look:x_y')$$,'Customers cannot write what was learned');
select t.throws($$insert into taste_rules(organization_id, trait, mode) values ('a0000000-0000-0000-0000-000000000001','look:night','avoid')$$,'Customers cannot write rules directly');
select public.set_content_media(:'l3', 1, '{f1000000-0000-0000-0000-000000000001}') as lv3 \gset
select public.reject_content(:'l3', 'design_style', null);
select public.set_taste_rule('a0000000-0000-0000-0000-000000000001','look:night','avoid');
select t.ok((select mode = 'avoid' from taste_rules where trait = 'look:night' and organization_id = 'a0000000-0000-0000-0000-000000000001'),'After two dislikes and no likes, the customer can accept a rule');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select t.ok(not exists (select 1 from taste_signals where organization_id = 'a0000000-0000-0000-0000-000000000001') and not exists (select 1 from taste_rules where organization_id = 'a0000000-0000-0000-0000-000000000001'),'Another agency sees none of this business''s learning');
select t.throws($$select public.set_taste_rule('a0000000-0000-0000-0000-000000000001','look:night','avoid')$$,'Another agency cannot accept a rule');
select t.throws($$select public.forget_taste('a0000000-0000-0000-0000-000000000001', null)$$,'Another agency cannot forget this business''s learning');
select t.throws($$select public.remove_taste_rule('a0000000-0000-0000-0000-000000000001','look:night')$$,'Another agency cannot remove a rule');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.forget_taste('a0000000-0000-0000-0000-000000000001','look:night');
select t.ok(not exists (select 1 from taste_signals where trait = 'look:night' and organization_id = 'a0000000-0000-0000-0000-000000000001') and not exists (select 1 from taste_rules where trait = 'look:night' and organization_id = 'a0000000-0000-0000-0000-000000000001'),'Forgetting an item deletes it and its rule');
select public.forget_taste('a0000000-0000-0000-0000-000000000001');
select t.ok(not exists (select 1 from taste_signals where organization_id = 'a0000000-0000-0000-0000-000000000001'),'Forgetting everything deletes everything');
reset role; delete from content_items where id in (:'l1',:'l2',:'l3'); delete from media_assets where id::text like 'f1000000-%';

-- Weekly plan (migration 0020)
set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select public.save_weekly_plan('a0000000-0000-0000-0000-000000000001', 'recommended', 9, 9, 9, '{0}', 0, 18);
select t.ok((select feed_per_week = 3 and reels_per_week = 2 and stories_per_week = 5 and publish_days = '{1,2,3,5,6}' from weekly_plans where organization_id = 'a0000000-0000-0000-0000-000000000001'),'Recommended uses the stored preset, not typed numbers');
select public.save_weekly_plan('a0000000-0000-0000-0000-000000000001', 'custom', 2, 1, 3, '{6,2,2}', 6, 9);
select t.ok((select strategy = 'custom' and feed_per_week = 2 and publish_days = '{2,6}' and review_weekday = 6 and review_hour = 9 from weekly_plans where organization_id = 'a0000000-0000-0000-0000-000000000001'),'My own keeps the customer numbers, days sorted and without repeats');
select t.throws($$select public.save_weekly_plan('a0000000-0000-0000-0000-000000000001', 'custom', 20, 0, 0, '{1}', 0, 18)$$,'Too many posts a week is refused');
select t.throws($$select public.save_weekly_plan('a0000000-0000-0000-0000-000000000001', 'ai', 1, 1, 1, '{1}', 0, 18)$$,'The AI plan cannot be chosen yet');
select t.throws($$insert into weekly_plans(organization_id, feed_per_week, reels_per_week, stories_per_week, publish_days) values ('a0000000-0000-0000-0000-000000000001',1,1,1,'{1}')$$,'Customers cannot write a plan directly');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select t.ok(not exists (select 1 from weekly_plans where organization_id = 'a0000000-0000-0000-0000-000000000001'),'Another agency cannot read this plan');
select t.throws($$select public.save_weekly_plan('a0000000-0000-0000-0000-000000000001', 'custom', 1, 1, 1, '{1}', 0, 18)$$,'Another agency cannot change this plan');
reset role;

-- set-up for the parallel test in run.sh
delete from spend_budgets; delete from usage_ledger; update usage_allowances set used=0,reserved=0,limit_qty=5;
\echo
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from t.results;
