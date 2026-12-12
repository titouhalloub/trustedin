-- Fix: validate_scoring_config crashed with "cannot get array length of a scalar" for any signal
-- that has a scalar arg (e.g. years_in_range {min,max}). Postgres may evaluate jsonb_array_length()
-- before the jsonb_typeof(...) = 'array' test in the same WHERE, so the length check is now inside a CASE.
create or replace function public.validate_scoring_config(cfg jsonb)
returns text
language plpgsql
immutable
as $function$
declare b record; s jsonb; msum numeric := 0; w numeric; keys text[] := public.scoring_signal_keys();
        pkeys text[] := public.scoring_param_keys(); a text; is_rec boolean := coalesce(cfg->>'model', '') = 'recruiter';
begin
  if cfg is null or jsonb_typeof(cfg->'blocks') <> 'object' then return 'config.blocks must be an object'; end if;
  if cfg->>'cap_unverified' is not null and (cfg->>'cap_unverified')::int > (case when is_rec then 1000 else 399 end) then
    return 'cap_unverified is too high';
  end if;
  for b in select key, value from jsonb_each(cfg->'blocks') loop
    if (b.value->>'max') is null or (b.value->>'max')::numeric <= 0 then return format('block %s needs a positive max', b.key); end if;
    msum := msum + (b.value->>'max')::numeric;
    if jsonb_typeof(b.value->'signals') <> 'array' then return format('block %s needs a signals array', b.key); end if;
    for s in select e from jsonb_array_elements(b.value->'signals') e loop
      if not (s->>'k' = any (keys)) then return format('unknown signal %s', s->>'k'); end if;
      if (s->>'k' = any (pkeys)) and not is_rec then return format('signal %s is only for recruiter models', s->>'k'); end if;
      w := (s->>'w')::numeric;
      if w is null or w < -150 or w > 400 then return format('weight of %s out of range', s->>'k'); end if;
      if coalesce(s->>'c', 'linear') not in ('binary','linear','log') then return format('bad curve for %s', s->>'k'); end if;
      if s->'args' is not null then
        if jsonb_typeof(s->'args') <> 'object' then return format('args of %s must be an object', s->>'k'); end if;
        for a in select key from jsonb_each(s->'args')
                 where (case when jsonb_typeof(value) = 'array' then jsonb_array_length(value) else 0 end) > 25 loop
          return format('too many values in %s of %s (max 25)', a, s->>'k');
        end loop;
      end if;
    end loop;
  end loop;
  if msum > 1000 then return 'block maxima must sum to at most 1000'; end if;
  return null;
end $function$;
