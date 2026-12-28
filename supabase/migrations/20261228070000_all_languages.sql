-- Any language, not only English, French and Arabic: page texts, skill names, tests, courses and search.
create or replace function public.is_lang(p text) returns boolean
language sql immutable parallel safe set search_path to 'pg_catalog' as $$ select p ~ '^[a-z]{2,3}(-[A-Z][A-Za-z]{1,3})?$' $$;

do $$ declare t text; begin
  foreach t in array array['skill_labels','skill_level_guides','assessments','assessment_items','learning_items'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_lang_check');
    execute format('alter table public.%I add constraint %I check (public.is_lang(lang))', t, t || '_lang_check');
  end loop;
end $$;

-- Page texts translated on first use. "checked" means a person has read the text.
create table if not exists public.ui_texts (
  lang text not null check (public.is_lang(lang)),
  key text not null check (char_length(key) between 1 and 1000),
  text text not null check (char_length(text) between 1 and 4100),
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (lang, key)
);
alter table public.ui_texts enable row level security;
revoke all on public.ui_texts from anon, authenticated;
grant all on public.ui_texts to service_role;
create or replace function public.ui_text_languages() returns table (lang text, texts bigint, unchecked bigint)
language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select u.lang, count(*), count(*) filter (where not u.checked) from public.ui_texts u group by u.lang order by u.lang
$$;
revoke all on function public.ui_text_languages() from public, anon, authenticated;
grant execute on function public.ui_text_languages() to service_role;

-- Accents are ignored in every script that uses them, not only in Western European letters.
create or replace function public.norm_text(t text) returns text
language sql immutable parallel safe set search_path to 'pg_catalog' as $$
  select btrim(regexp_replace(translate(
    normalize(regexp_replace(normalize(regexp_replace(lower(coalesce(t, '')), '[' || chr(1611) || '-' || chr(1618) || chr(1600) || chr(1648) || ']', '', 'g'), NFD),
      '[' || chr(768) || '-' || chr(879) || ']', '', 'g'), NFC),
    chr(322) || chr(248) || chr(273) || chr(305) || chr(1570) || chr(1571) || chr(1573) || chr(1649) || chr(1609) || chr(1577),
    'lodi' || chr(1575) || chr(1575) || chr(1575) || chr(1575) || chr(1610) || chr(1607)), '\s+', ' ', 'g'))
$$;
update public.skill_labels set label = label; -- works out the stored "norm" again

-- Chinese, Japanese, Korean, Thai, Lao, Khmer and Burmese do not put a space around every word.
create or replace function public.has_term(p_text text, p_term text) returns boolean
language plpgsql immutable parallel safe set search_path to 'pg_catalog' as $$
declare term text := public.norm_text(p_term); prefix text := ''; ar_al text := chr(1575) || chr(1604);
begin
  if term = '' or coalesce(p_text, '') = '' then return false; end if;
  if term ~ ('[' || chr(3584) || '-' || chr(3839) || chr(4096) || '-' || chr(4255) || chr(6016) || '-' || chr(6143) || chr(12352) || '-' || chr(40959) || chr(44032) || '-' || chr(55203) || ']') then
    return position(term in public.norm_text(p_text)) > 0;
  end if;
  if ascii(term) between 1536 and 1791 then
    if left(term, 2) = ar_al and length(term) > 4 then term := substr(term, 3); end if;
    prefix := '(?:[' || chr(1608) || chr(1601) || ']?(?:[' || chr(1576) || chr(1603) || ']?' || ar_al || '|' || chr(1604) || chr(1604)
              || '|[' || chr(1576) || chr(1604) || chr(1603) || '])?)';
  end if;
  term := regexp_replace(term, '([].*+?^${}()|\\[])', '\\\1', 'g');
  return public.norm_text(p_text) ~ ('(?:^|[^[:alnum:]+#&])' || prefix || term || '(?:$|[^[:alnum:]+#&])');
end $$;

-- A new skill keeps the language the person was using.
create or replace function public.propose_skill_in(p_name text, p_lang text) returns uuid
language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare v uuid := public.resolve_skill(p_name);
begin
  if v is not null then return v; end if;
  v := public.resolve_or_propose_skill(p_name);
  if public.is_lang(p_lang) then update public.skill_labels set lang = p_lang where skill_id = v and preferred and lang <> p_lang; end if;
  return v;
end $$;
revoke all on function public.propose_skill_in(text, text) from public, anon, authenticated;
grant execute on function public.propose_skill_in(text, text) to service_role;
