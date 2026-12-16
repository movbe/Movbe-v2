-- Movbe: the language a signed-in user chose, so it follows them to every device.
-- Null means "not chosen": the site uses the device's cookie or browser language.

alter table public.profiles
  add column if not exists locale text;

alter table public.profiles drop constraint if exists profiles_locale_check;
alter table public.profiles
  add constraint profiles_locale_check check (locale is null or locale in ('es', 'en'));
