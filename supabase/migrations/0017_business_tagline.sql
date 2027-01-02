-- A short line a business can save once ("tagline"). Festival designs read the business name and this line from here, so they can never show another business's words.
alter table organizations add column tagline text check (tagline is null or length(tagline) <= 70);
grant update (tagline) on organizations to authenticated;
