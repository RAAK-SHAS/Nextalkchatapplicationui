-- Unique display names (case-insensitive).
-- The app already checks names before joining; this makes it a hard guarantee.
-- Safe to run more than once. If duplicate names already exist the index cannot
-- be built; the notice tells you, and the app-level check keeps working.
do $$
begin
  create unique index if not exists profiles_display_name_lower_key
    on public.profiles (lower(display_name));
exception
  when unique_violation then
    raise notice 'Duplicate display names exist; resolve them, then run this again.';
end
$$;
