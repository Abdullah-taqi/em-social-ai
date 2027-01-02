-- Each business can save one theme colour. Festival designs use it, so two businesses using the same template look different (DSN-6).
alter table organizations add column theme_colour text check (theme_colour is null or theme_colour ~ '^#[0-9a-fA-F]{6}$');
grant update (theme_colour) on organizations to authenticated;
