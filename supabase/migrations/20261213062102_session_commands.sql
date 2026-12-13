begin;
set local lock_timeout = '3s';

alter table public.session add column revision bigint not null default 0;
create view public.chipindex_versioned_snapshot with (security_invoker = true) as
select v.*, s.revision from public.chipindex_snapshot v join public.session s using (id);
revoke all on public.chipindex_versioned_snapshot from public, anon, authenticated;
grant select on public.chipindex_versioned_snapshot to anon, authenticated;

-- Keep receipts and implementation helpers outside the PostgREST API schema.
create schema chipindex_internal;
revoke all on schema chipindex_internal from public;
grant usage on schema chipindex_internal to anon, authenticated;

create table chipindex_internal.receipt (
  request_id uuid primary key,
  fingerprint bytea not null,
  session_id uuid not null references public.session(id) on delete cascade,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index receipt_session on chipindex_internal.receipt(session_id);
grant select, insert on chipindex_internal.receipt to anon, authenticated;

create function chipindex_internal.balance(bought bigint, final bigint, forced boolean)
returns bigint language plpgsql immutable set search_path = '' as $$
begin
  if final is null or final < 0 then raise exception 'Invalid final chips' using errcode='CI400'; end if;
  if final <> bought and not coalesce(forced, false) then
    raise exception 'unbalanced' using errcode = 'CI422',
      detail = jsonb_build_object('diff', final - bought, 'total_buyin', bought, 'total_final', final)::text;
  end if;
  return final - bought;
end $$;

-- Start and import share the same normalized opening rows. Imports retain
-- their synthetic amounts and have no live start/end times.
create function chipindex_internal.create_session(g uuid, body jsonb, stamp timestamptz)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  created public.session;
  member_count int;
  opening jsonb := body->'opening';
begin
  perform 1 from public."group" where id = g and deleted_at is null for share;
  if not found then raise exception 'Group not found' using errcode = 'CI404'; end if;
  if coalesce(body->>'status','') not in ('OPEN','SETTLED') or coalesce(jsonb_array_length(opening),0) = 0 then
    raise exception 'Invalid opening' using errcode = 'CI400';
  end if;
  perform 1 from group_player where group_id = g and deleted_at is null
    and player_id in (select (x->>'player_id')::uuid from jsonb_array_elements(opening) x) for share;
  get diagnostics member_count = row_count;
  if member_count <> jsonb_array_length(opening) then
    raise exception 'Select distinct active group members' using errcode = 'CI403';
  end if;
  insert into public.session(group_id,date,description,exchange_rate,buy_in_unit,status,started_at)
    values(g,(body->>'date')::date,nullif(body->>'description',''),(body->>'exchange_rate')::numeric,
      (body->>'buy_in_unit')::int,body->>'status',case when body->>'status'='OPEN' then stamp end)
    returning * into created;
  insert into session_participant(session_id,player_id,created_at,final_chips,settled_at)
    select created.id,player_id,stamp,final_chips,case when created.status='SETTLED' then stamp end
    from jsonb_to_recordset(opening) x(player_id uuid,final_chips int);
  insert into buy_in(session_id,player_id,amount,created_at)
    select created.id,player_id,amount,stamp from jsonb_to_recordset(opening) x(player_id uuid,amount int);
  return to_jsonb(created);
end $$;

create function chipindex_internal.settle(s uuid, body jsonb, stamp timestamptz)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  bought bigint;
  final bigint;
  delta bigint;
  finals jsonb := body->'finals';
begin
  if jsonb_typeof(finals) is distinct from 'array' then raise exception 'Invalid finals' using errcode='CI400'; end if;
  if not exists (select from session_participant where session_id=s and deleted_at is null) then
    raise exception 'No participants' using errcode = 'CI400';
  end if;
  if exists (
    select from (select * from session_participant where session_id=s and deleted_at is null) p
    full join jsonb_to_recordset(finals) f(player_id uuid, final_chips int) using(player_id)
    where p.id is null or (p.settled_at is null and f.final_chips is null)
      or (p.settled_at is not null and (p.final_chips is null or f.final_chips <> p.final_chips))
      or f.final_chips < 0
  ) or (select count(distinct (x->>'player_id')::uuid) from jsonb_array_elements(finals) x)
       <> jsonb_array_length(finals) then
    raise exception 'Participant state changed. Refresh and try again.' using errcode = 'CI409';
  end if;
  select coalesce(sum(amount),0) into bought from buy_in where session_id=s and deleted_at is null;
  update session_participant p set final_chips=f.final_chips,settled_at=stamp,updated_at=stamp
    from jsonb_to_recordset(finals) f(player_id uuid, final_chips int)
    where p.session_id=s and p.player_id=f.player_id and p.deleted_at is null and p.settled_at is null;
  select sum(final_chips) into final from session_participant where session_id=s and deleted_at is null;
  delta := chipindex_internal.balance(bought,final,(body->>'force')::boolean);
  update public.session set status='SETTLED', ended_at=stamp where id=s;
  return jsonb_build_object('id',s,'diff',delta);
end $$;

-- Replace only the active set. Never reassign, revive or regenerate existing event IDs.
create function chipindex_internal.edit(target public.session, body jsonb, stamp timestamptz)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  roster jsonb := body->'participants';
  flows jsonb;
  delta bigint;
  s uuid := target.id;
begin
  if roster is not null then
    if target.status <> 'SETTLED' then raise exception 'Session is not settled' using errcode='CI409'; end if;
    if exists (select from jsonb_array_elements(roster) x where (x->>'final_chips')::int is null
                  or (x->>'final_chips')::int<0 or jsonb_typeof(x->'buy_ins') is distinct from 'array') then
      raise exception 'Invalid participant' using errcode='CI400';
    end if;
    if jsonb_array_length(roster)=0 or (select count(distinct (x->>'player_id')::uuid)
      from jsonb_array_elements(roster) x) <> jsonb_array_length(roster) then
      raise exception 'Select distinct players' using errcode='CI400';
    end if;
    if exists (
      select from jsonb_to_recordset(roster) x(player_id uuid)
      where not exists (select from session_participant where session_id=s and player_id=x.player_id and deleted_at is null)
        and not exists (select from group_player where group_id=target.group_id and player_id=x.player_id and deleted_at is null for share)
    ) then raise exception 'Player is not an active group member' using errcode='CI403'; end if;

    select coalesce(jsonb_agg(b || jsonb_build_object('player_id',p->>'player_id')),'[]') into flows
      from jsonb_array_elements(roster) p cross join lateral jsonb_array_elements(p->'buy_ins') b;
    if exists (select from jsonb_to_recordset(flows) x(id uuid,player_id uuid)
      left join buy_in b on b.id=x.id and b.session_id=s and b.player_id=x.player_id and b.deleted_at is null
      where x.id is not null group by x.id having count(*)<>1 or count(b.id)<>1)
    then raise exception 'Invalid or repeated buy-in. Refresh and try again.' using errcode='CI409'; end if;
    delta := chipindex_internal.balance(
      (select coalesce(sum((x->>'amount')::int),0) from jsonb_array_elements(flows) x),
      (select sum((x->>'final_chips')::int) from jsonb_array_elements(roster) x),
      (body->>'force')::boolean);

    insert into session_participant(session_id,player_id,final_chips,settled_at,updated_at)
      select s,player_id,final_chips,coalesce(target.ended_at,stamp),stamp
      from jsonb_to_recordset(roster) x(player_id uuid,final_chips int)
      on conflict(session_id,player_id) do update set final_chips=excluded.final_chips,
        settled_at=coalesce(session_participant.settled_at,excluded.settled_at),deleted_at=null,updated_at=stamp;
    update session_participant p set deleted_at=stamp,updated_at=stamp where session_id=s and deleted_at is null
      and not exists(select from jsonb_to_recordset(roster) x(player_id uuid) where x.player_id=p.player_id);
    update buy_in b set deleted_at=stamp,updated_at=stamp where session_id=s and deleted_at is null
      and not exists(select from jsonb_to_recordset(flows) x(id uuid) where x.id=b.id);
    update buy_in b set amount=x.amount,created_at=coalesce(x.created_at,b.created_at),updated_at=stamp
      from jsonb_to_recordset(flows) x(id uuid,amount int,created_at timestamptz)
      where b.id=x.id and b.session_id=s and (b.amount<>x.amount or b.created_at<>x.created_at);
    insert into buy_in(session_id,player_id,amount,created_at)
      select s,player_id,amount,coalesce(created_at,stamp)
      from jsonb_to_recordset(flows) x(id uuid,player_id uuid,amount int,created_at timestamptz)
      where id is null;
  end if;
  update public.session set exchange_rate=(body->>'exchange_rate')::numeric,
    date=coalesce((body->>'date')::date,date),
    description=case when body ? 'description' then body->>'description' else description end where id=s;
  return jsonb_strip_nulls(jsonb_build_object('id',s,'diff',delta));
end $$;

create function chipindex_internal.buy(target public.session, op text, body jsonb, stamp timestamptz)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  s uuid := target.id;
  entries jsonb := body->'entries';
  item record;
  participant public.session_participant;
  purchase public.buy_in;
  amount_in int := (body->>'amount')::int;
  matched int;
begin
  if op in ('join','buy') then
    if coalesce(jsonb_array_length(entries),0) not between 1 and 100
       or (select count(distinct (x->>'player_id')::uuid) from jsonb_array_elements(entries) x) <> jsonb_array_length(entries)
       or (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(entries) x) <> jsonb_array_length(entries)
    then raise exception 'Invalid batch' using errcode='CI400'; end if;
    -- Legacy clients may replay a batch after settlement, using the original event IDs.
    select count(*) into matched from jsonb_to_recordset(entries) x(id uuid,player_id uuid)
      join buy_in b on b.id=x.id and b.player_id=x.player_id and b.session_id=s
        and b.amount=amount_in and b.deleted_at is null;
    if matched=jsonb_array_length(entries) then return null; end if;
  else
    entries := jsonb_build_array(body);
  end if;
  if target.status<>'OPEN' then raise exception 'Session is not open' using errcode='CI409'; end if;
  for item in select * from jsonb_to_recordset(entries) x(player_id uuid) loop
    select * into participant from session_participant
      where session_id=s and player_id=item.player_id and deleted_at is null;
    if participant.settled_at is not null then
      raise exception 'Cashed-out participant cannot buy in' using errcode='CI409';
    end if;
    if op='buy' and participant.id is null then
      raise exception 'Buy-ins are limited to participants in this session' using errcode='CI403';
    end if;
    if op in ('join','add') or participant.id is null then
      perform 1 from group_player where group_id=target.group_id and player_id=item.player_id and deleted_at is null for share;
      if not found then raise exception 'Player is not an active group member' using errcode='CI403'; end if;
    end if;
    if participant.id is null then
      insert into session_participant(session_id,player_id,created_at,updated_at)
        values(s,item.player_id,stamp,stamp)
        on conflict(session_id,player_id) do update set deleted_at=null,settled_at=null,
          final_chips=null,created_at=stamp,updated_at=stamp where session_participant.deleted_at is not null
        returning * into participant;
      if not found then raise exception 'Participant changed' using errcode='CI409'; end if;
    end if;
  end loop;
  if op='add' then return to_jsonb(participant); end if;
  if op='single' then
    insert into buy_in(session_id,player_id,amount,created_at)
      values(s,participant.player_id,amount_in,stamp) returning * into purchase;
    return to_jsonb(purchase);
  end if;
  insert into buy_in(id,session_id,player_id,amount,created_at)
    select id,s,player_id,amount_in,stamp from jsonb_to_recordset(entries) x(id uuid,player_id uuid);
  return jsonb_build_object('count',jsonb_array_length(entries));
end $$;

create function chipindex_internal.live(s uuid, op text, body jsonb, stamp timestamptz)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  pid uuid := (body->>'player_id')::uuid;
  frozen timestamptz;
begin
  if op='revoke' then
    select player_id into pid from buy_in where session_id=s and id=(body->>'id')::uuid and deleted_at is null;
    if not found then raise exception 'Buy-in not found' using errcode='CI404'; end if;
  end if;
  select settled_at into frozen from session_participant where session_id=s and player_id=pid and deleted_at is null;
  if not found then raise exception 'Participant not found' using errcode='CI404'; end if;
  if op='remove' then
    update session_participant set deleted_at=stamp,updated_at=stamp where session_id=s and player_id=pid;
    update buy_in set deleted_at=stamp,updated_at=stamp where session_id=s and player_id=pid and deleted_at is null;
  elsif op='undo' then
    if frozen is null then raise exception 'Participant has not cashed out' using errcode='CI409'; end if;
    update session_participant set final_chips=null,settled_at=null,updated_at=stamp where session_id=s and player_id=pid;
  elsif frozen is not null then raise exception 'Participant has already cashed out' using errcode='CI409';
  elsif op='cash' then
    if coalesce((body->>'final_chips')::int,-1)<0 then raise exception 'Invalid chips' using errcode='CI400'; end if;
    update session_participant set final_chips=(body->>'final_chips')::int,settled_at=stamp,updated_at=stamp
      where session_id=s and player_id=pid;
    return jsonb_build_object('player_id',pid,'final_chips',body->'final_chips','settled_at',stamp);
  elsif op='revoke' then
    update buy_in set deleted_at=stamp,updated_at=stamp where session_id=s and id=(body->>'id')::uuid;
  else raise exception 'Unknown command' using errcode='CI400';
  end if;
  return '{}'::jsonb;
end $$;

create function public.chipindex_command(g uuid, s uuid, op text, body jsonb,
  request_id_in uuid default null, expected_revision bigint default null)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  target public.session;
  prior chipindex_internal.receipt;
  digest bytea;
  result jsonb;
  stamp timestamptz;
begin
  if op in ('create','edit') and coalesce((body->>'exchange_rate')::numeric,0)<=0 then
    raise exception 'Invalid exchange rate' using errcode='CI400';
  end if;
  -- Acquire locks in a fixed order. Replays must win over stale version checks.
  if request_id_in is not null then
    digest := sha256(convert_to(jsonb_build_array(g,s,op,body,expected_revision)::text,'UTF8'));
    perform pg_advisory_xact_lock(hashtextextended(request_id_in::text,0));
    select * into prior from chipindex_internal.receipt where request_id=request_id_in;
    if found then
      if prior.fingerprint<>digest then raise exception 'Request ID already used' using errcode='CI409'; end if;
      return prior.result;
    end if;
  end if;
  if op='create' then
    result := chipindex_internal.create_session(g,body,clock_timestamp());
    s := (result->>'id')::uuid;
  else
    select * into target from public.session where group_id=g and id=s and deleted_at is null for update;
    if not found then raise exception 'Session not found' using errcode='CI404'; end if;
    if expected_revision is not null and target.revision<>expected_revision then
      raise exception 'Session changed. Refresh and try again.' using errcode='CI409';
    end if;
    stamp := clock_timestamp();
    if op='edit' then result := chipindex_internal.edit(target,body,stamp);
    elsif op='delete' then
      update public.session set deleted_at=stamp where id=s;
      result := '{}'::jsonb;
    elsif op in ('buy','join','single','add') then
      result := chipindex_internal.buy(target,op,body,stamp);
      if result is null then return jsonb_build_object('count',jsonb_array_length(body->'entries')); end if;
    elsif target.status<>'OPEN' then raise exception 'Session is not open' using errcode='CI409';
    elsif op='settle' then result := chipindex_internal.settle(s,body,stamp);
    else result := chipindex_internal.live(s,op,body,stamp);
    end if;
    update public.session set revision=revision+1,updated_at=stamp where id=s;
  end if;
  if request_id_in is not null then
    insert into chipindex_internal.receipt(request_id,fingerprint,session_id,result)
      values(request_id_in,digest,s,result);
  end if;
  return result;
end $$;

create function public.chipindex_create_player(g uuid, player_name text)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  p public.player;
  membership public.group_player;
begin
  perform 1 from public."group" where id=g and deleted_at is null for share;
  if not found then raise exception 'Group not found' using errcode='CI404'; end if;
  if btrim(player_name)='' then raise exception 'Name required' using errcode='CI400'; end if;
  insert into player(name) values(player_name) returning * into p;
  insert into group_player(group_id,player_id) values(g,p.id) returning * into membership;
  return jsonb_build_object('player',p,'group_player',membership);
end $$;

-- Leave timezone-sensitive comparison of imported dates to the browser.
create function public.chipindex_directory(g uuid, excluded uuid default null)
returns jsonb language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('recent_activity',
    jsonb_build_object('joined_at',m.created_at,'latest_started_at',a.started,
                       'latest_import_date',a.imported)) order by m.created_at,p.id),'[]')
  from group_player m join player p on p.id=m.player_id and p.deleted_at is null
  left join (
    select sp.player_id, max(s.started_at) started,
      max(s.date) filter (where s.started_at is null) imported
    from public.session s join session_participant sp on sp.session_id=s.id and sp.deleted_at is null
    where s.group_id=g and s.deleted_at is null and s.id is distinct from excluded
    group by sp.player_id
  ) a on a.player_id=p.id
  where m.group_id=g and m.deleted_at is null
$$;

revoke all on all functions in schema chipindex_internal from public;
grant execute on all functions in schema chipindex_internal to anon, authenticated;
revoke all on function public.chipindex_command, public.chipindex_create_player, public.chipindex_directory from public;
grant execute on function public.chipindex_command, public.chipindex_create_player, public.chipindex_directory to anon, authenticated;
commit;
