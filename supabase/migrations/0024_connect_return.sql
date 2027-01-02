-- Where to send the person after Instagram connect: the Settings page (default) or the guided Setup (IG-1).
alter table private.connect_attempts add column return_to text not null default 'settings' check (return_to in ('settings', 'setup'));
