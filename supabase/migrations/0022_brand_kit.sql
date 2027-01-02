-- Brand kit (DSN-10, DSN-11): several theme colours, contact details, and what is shown on every design (logo, name, tagline, phone, email, website).
create function private.all_hex(c text[]) returns boolean language sql immutable as $$ select not exists (select 1 from unnest(c) x where x !~ '^#[0-9a-fA-F]{6}$') $$;
alter table organizations
  add column theme_colours text[] not null default '{}' check (cardinality(theme_colours) <= 5 and private.all_hex(theme_colours)),
  add column contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9+() .-]{6,20}$'),
  add column contact_email text check (contact_email is null or (length(contact_email) <= 120 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  add column design_show jsonb not null default '{"logo":true,"name":true,"tagline":true,"phone":true,"email":true,"website":true}' check (jsonb_typeof(design_show) = 'object');
update organizations set theme_colours = array[theme_colour] where theme_colour is not null;
grant update (theme_colours, contact_phone, contact_email, design_show) on organizations to authenticated;
