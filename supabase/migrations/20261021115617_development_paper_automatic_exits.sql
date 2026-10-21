-- Trusted quote inserts evaluate automatic paper exits in the same transaction.
-- No provider connection or browser price-write capability is enabled.
begin;
alter table private.development_paper_quotes add column last_price double precision check(last_price>0 and last_price<=1000000000);
alter table private.development_paper_quotes add column ingestion_fingerprint text;
alter table private.development_paper_audit drop constraint development_paper_audit_operation_check;
alter table private.development_paper_audit add constraint development_paper_audit_operation_check check(operation in ('create','cancel','expire','append_note','prepare','open','close','auto_close'));
create or replace function private.apply_development_paper(p_actor uuid, p_operation text, p_request_id uuid, p_mutation_id uuid, p_expected_revision bigint, p_details jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid; row private.development_paper_records; prior private.development_paper_receipts;
  source private.paper_source_versions; fingerprint text; result jsonb; stamp text;
  snapshot jsonb; draft jsonb; ctx jsonb; note jsonb; expiration timestamptz;
  side text; quantity numeric; price numeric; direction text;
  quote private.development_paper_quotes; phase_name text; exit_reason text; evidence jsonb; friction jsonb;
  observed_price double precision; fill_price double precision; limit_price double precision;
  stop_price double precision; target_price double precision; qty double precision; turnover double precision;
  slip_cost double precision; variable_charge double precision; charges double precision; gross double precision;
begin
  actor := p_actor;
  if actor is null or not exists(select 1 from auth.users u where u.id=actor and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb) then raise exception 'Development paper access denied' using errcode='42501'; end if;
  perform 1 from private.development_paper_access a where a.user_id=actor and a.expires_at>statement_timestamp() for share;
  if not found then raise exception 'Development paper access denied' using errcode='42501'; end if;
  if p_request_id is null or p_mutation_id is null or p_operation is null or
    p_operation not in ('create','cancel','expire','append_note','prepare','open','close','auto_close') or p_details is null or
    jsonb_typeof(p_details) <> 'object' or octet_length(p_details::text)>65536 or
    (p_expected_revision is not null and p_expected_revision not between 1 and 9007199254740990)
  then raise exception 'Invalid paper operation' using errcode='22023'; end if;
  fingerprint := encode(sha256(convert_to(jsonb_build_object('operation',p_operation,'requestId',p_request_id,'expectedRevision',p_expected_revision,'details',p_details)::text,'UTF8')),'hex');
  -- Serialize retry identity first, then the request. Hash collisions only serialize extra work.
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':mutation:' || p_mutation_id::text,0));
  select * into prior from private.development_paper_receipts r where r.user_id=actor and r.mutation_id=p_mutation_id;
  if found then
    if prior.fingerprint <> fingerprint then return jsonb_build_object('status','mutation_mismatch'); end if;
    return prior.result || jsonb_build_object('status','already_applied');
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || ':request:' || p_request_id::text,0));
  select * into row from private.development_paper_records r where r.user_id=actor and r.request_id=p_request_id for update;
  stamp := to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  if p_operation='create' then
    if row.user_id is not null or p_expected_revision is not null then return jsonb_build_object('status','conflict','currentRevision',row.revision); end if;
    if (p_details - array['sourceVersionId','side','quantity','expiresAt','limitPrice']) <> '{}'::jsonb or
      not (p_details ?& array['sourceVersionId','side','quantity','expiresAt']) then raise exception 'Invalid create fields' using errcode='22023'; end if;
    select * into source from private.paper_source_versions s where s.id=(p_details->>'sourceVersionId')::uuid;
    if not found then return jsonb_build_object('status','source_unavailable'); end if;
    expiration := (p_details->>'expiresAt')::timestamptz;
    side := p_details->>'side'; quantity := (p_details->>'quantity')::numeric;
    if side is null or side not in ('buy','sell') or jsonb_typeof(p_details->'quantity') is distinct from 'number' or
      quantity is null or quantity <> trunc(quantity) or quantity not between 1 and 1000000 or
      expiration is null or expiration < stamp::timestamptz + interval '1 second' or expiration > stamp::timestamptz + interval '1 day' or
      (source.setup_snapshot ? 'validUntil' and expiration > (source.setup_snapshot->>'validUntil')::timestamptz) or
      (source.setup_snapshot ? 'publishedAt' and stamp::timestamptz < (source.setup_snapshot->>'publishedAt')::timestamptz)
    then raise exception 'Invalid paper plan' using errcode='22023'; end if;
    direction := case when side='buy' then 'long' else 'short' end;
    if direction is distinct from source.setup_snapshot->>'direction' then raise exception 'Direction mismatch' using errcode='22023'; end if;
    snapshot := source.setup_snapshot || jsonb_build_object('capturedAt',stamp);
    draft := jsonb_build_object('instrument',snapshot->'instrument','side',side,'quantity',quantity,'productType','intraday','validity','day','orderType','market');
    if p_details ? 'limitPrice' then
      price := (p_details->>'limitPrice')::numeric;
      if jsonb_typeof(p_details->'limitPrice') is distinct from 'number' or price is null or price <= 0 or price > 1000000000 then raise exception 'Invalid limit price' using errcode='22023'; end if;
      draft := draft || jsonb_build_object('orderType','limit','limitPrice',price);
    end if;
    row.request := jsonb_build_object('id',p_request_id,'userId',actor,'opportunityVersionId',source.id,'status','draft','orderDraft',draft,'setupSnapshot',snapshot,'createdAt',stamp,'expiresAt',to_char(expiration at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    row.context := jsonb_build_object('userId',actor,'paperFollowRequestId',p_request_id,'opportunityVersionId',source.id,'setupSnapshot',snapshot,'journal','[]'::jsonb);
    row.revision:=1; row.journal_revision:=1;
    insert into private.development_paper_records(user_id,request_id,source_version_id,request,revision,context,journal_revision) values(actor,p_request_id,source.id,row.request,1,row.context,1);
  else
    if row.user_id is null then return jsonb_build_object('status','not_found'); end if;
    if p_expected_revision is null or p_expected_revision <> (case when p_operation='append_note' then row.journal_revision else row.revision end) then
      return jsonb_build_object('status','conflict','currentRevision',case when p_operation='append_note' then row.journal_revision else row.revision end);
    end if;
    if p_operation='append_note' then
      if (p_details - array['id','kind','note']) <> '{}'::jsonb or not (p_details ?& array['id','kind','note']) or
        jsonb_typeof(p_details->'note') is distinct from 'string' or
        char_length(private.paper_trim(p_details->>'note')) not between 1 and 4000 or octet_length(private.paper_trim(p_details->>'note')) > 4000 or
        p_details->>'kind' is null or p_details->>'kind' not in ('plan_note','management_note','review_note') or
        jsonb_typeof(p_details->'id') is distinct from 'string' or char_length(private.paper_trim(p_details->>'id')) not between 1 and 128 or private.paper_trim(p_details->>'id') !~ '^[A-Za-z0-9_-]{1,128}$' or
        exists(select 1 from jsonb_array_elements(row.context->'journal') e where e->>'id'=private.paper_trim(p_details->>'id'))
      then raise exception 'Invalid journal entry' using errcode='22023'; end if;
      note := jsonb_build_object('id',private.paper_trim(p_details->>'id'),'kind',p_details->>'kind','note',private.paper_trim(p_details->>'note'),'paperFollowRequestId',p_request_id,'opportunityVersionId',row.source_version_id,'createdAt',stamp);
      row.context := jsonb_set(row.context,'{journal}',(row.context->'journal') || jsonb_build_array(note));
      row.journal_revision:=row.journal_revision+1;
      update private.development_paper_records set context=row.context,journal_revision=row.journal_revision where user_id=actor and request_id=p_request_id;

    elsif p_operation='prepare' then
      if p_details <> '{}'::jsonb then raise exception 'Unexpected prepare fields' using errcode='22023'; end if;
      if row.request->>'status'<>'draft' or stamp::timestamptz >= (row.request->>'expiresAt')::timestamptz then return jsonb_build_object('status','invalid_transition'); end if;
      row.request := row.request || '{"status":"awaiting_market_data"}'::jsonb;
      row.revision := row.revision+1;
      update private.development_paper_records set request=row.request,revision=row.revision where user_id=actor and request_id=p_request_id;
    elsif p_operation in ('open','close','auto_close') then
      if (p_operation='open' and (row.request->>'status'<>'awaiting_market_data' or row.position is not null or stamp::timestamptz >= (row.request->>'expiresAt')::timestamptz)) or
         (p_operation in ('close','auto_close') and (row.request->>'status'<>'active' or row.position->>'status' is distinct from 'open'))
      then return jsonb_build_object('status','invalid_transition'); end if;
      if (p_operation='open' and ((p_details-array['stopLoss','target'])<>'{}'::jsonb or not(p_details?'stopLoss'))) or
         (p_operation='close' and p_details<>'{}'::jsonb) or (p_operation='auto_close' and (p_details-array['quoteId']<>'{}'::jsonb or jsonb_typeof(p_details->'quoteId') is distinct from 'string'))
      then raise exception 'Unexpected fill fields' using errcode='22023'; end if;
      if p_operation='open' then
        if jsonb_typeof(p_details->'stopLoss') is distinct from 'number' or (p_details?'target' and jsonb_typeof(p_details->'target') is distinct from 'number') then raise exception 'Invalid risk levels' using errcode='22023'; end if;
        stop_price := (p_details->>'stopLoss')::double precision; target_price := (p_details->>'target')::double precision;
        if stop_price is null or not(stop_price>0 and stop_price<=1000000000) or (target_price is not null and not(target_price>0 and target_price<=1000000000)) then raise exception 'Invalid risk levels' using errcode='22023'; end if;
      end if;
      phase_name := case when p_operation='open' then 'entry' else 'exit' end;
      -- Only ingestion/review outside client roles can create these immutable records.
      -- A fixture observation can only serve one of the explicitly disposable fixture users.
      select * into quote from private.development_paper_quotes q where q.user_id=actor and q.request_id=p_request_id and q.phase=phase_name
        and (p_operation<>'auto_close' or q.id=(p_details->>'quoteId')::uuid)
        and q.instrument=row.request#>'{orderDraft,instrument}' and q.approved_until>stamp::timestamptz
        and (q.evidence_kind='licensed' or (actor in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002') and exists(select 1 from auth.users u where u.id=actor and u.raw_app_meta_data->>'fixture'='nivedge-m006-http')))
        order by q.observed_at desc,q.id desc limit 1;
      if not found or quote.observed_at>stamp::timestamptz or quote.received_at>stamp::timestamptz or
        quote.observed_at<stamp::timestamptz-interval '30 seconds' or
        (p_operation='open' and quote.observed_at<(row.request->>'createdAt')::timestamptz) or
        (p_operation in ('close','auto_close') and quote.observed_at<(row.position->>'openedAt')::timestamptz)
      then return jsonb_build_object('status','fill_unavailable'); end if;
      exit_reason := 'manual';
      if p_operation='auto_close' then
        if quote.last_price is null then return jsonb_build_object('status','fill_unavailable'); end if;
        direction := row.position->>'direction'; stop_price := (row.position->>'stopLoss')::double precision; target_price := (row.position->>'target')::double precision;
        if (direction='long' and quote.last_price<=stop_price) or (direction='short' and quote.last_price>=stop_price) then exit_reason := 'stop_loss';
        elsif target_price is not null and ((direction='long' and quote.last_price>=target_price) or (direction='short' and quote.last_price<=target_price)) then exit_reason := 'target';
        else return jsonb_build_object('status','waiting'); end if;
      end if;
      side := row.request#>>'{orderDraft,side}';
      if p_operation in ('close','auto_close') then side := case when side='buy' then 'sell' else 'buy' end; end if;
      observed_price := case when side='buy' then quote.ask else quote.bid end;
      if observed_price is null then return jsonb_build_object('status','fill_unavailable'); end if;
      if p_operation='open' and row.request#>>'{orderDraft,orderType}' not in ('market','limit') then return jsonb_build_object('status','invalid_transition'); end if;
      limit_price := case when p_operation='open' and row.request#>>'{orderDraft,orderType}'='limit' then (row.request#>>'{orderDraft,limitPrice}')::double precision else null end;
      if limit_price is not null and ((side='buy' and observed_price>limit_price) or (side='sell' and observed_price<limit_price)) then return jsonb_build_object('status','waiting'); end if;
      fill_price := observed_price * (1.0::double precision + (case when side='buy' then 1.0 else -1.0 end)* (quote.slippage_bps/10000.0::double precision));
      if limit_price is not null then fill_price := case when side='buy' then least(fill_price,limit_price) else greatest(fill_price,limit_price) end; end if;
      qty := (row.request#>>'{orderDraft,quantity}')::double precision;
      turnover := fill_price*qty; slip_cost := abs(fill_price-observed_price)*qty;
      variable_charge := turnover*(quote.turnover_charge_bps/10000.0::double precision); charges := quote.fixed_charge+variable_charge;
      friction := jsonb_build_object('policyReference',quote.policy_reference,'phase',phase_name,'side',side,'observedPrice',observed_price,
        'configuredSlippageBps',quote.slippage_bps,'effectiveSlippageBps',(abs(fill_price-observed_price)/observed_price)*10000.0::double precision,
        'simulatedPrice',fill_price,'turnover',turnover,'slippageCost',slip_cost,'fixedSimulatedCharge',quote.fixed_charge,
        'turnoverChargeBps',quote.turnover_charge_bps,'turnoverSimulatedCharge',variable_charge,'totalSimulatedCharges',charges,
        'totalExecutionFriction',slip_cost+charges,'assumptions',jsonb_build_array('Configured simulation assumptions; not broker or statutory fees.'));
      if limit_price is not null then friction := friction || jsonb_build_object('priceLimit',limit_price); end if;
      evidence := jsonb_build_object('paperFollowRequestId',p_request_id,'executionMode','paper','methodologyVersion','development-paper-fill-v1',
        'marketDataSourceReference',quote.source_reference,'referenceTimestamp',to_char(quote.observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'simulatedFillTimestamp',stamp,'simulatedFillPrice',fill_price,'quantity',qty,'executionFriction',friction,
        'assumptions',jsonb_build_array('PAPER / SIMULATED — NO BROKER EXECUTION','Request-bound approved quote; maximum age 30 seconds.',quote.provenance_reference,'Paper exit reason: '||exit_reason));
      if p_operation='open' then
        direction := case when side='buy' then 'long' else 'short' end;
        if (direction='long' and (stop_price>=fill_price or target_price<=fill_price)) or (direction='short' and (stop_price<=fill_price or target_price>=fill_price)) then raise exception 'Risk levels do not bound fill' using errcode='22023'; end if;
        row.position := jsonb_build_object('id',p_request_id,'paperFollowRequestId',p_request_id,'opportunityVersionId',row.source_version_id,
          'instrument',row.request#>'{orderDraft,instrument}','direction',direction,'quantity',qty,'entryPrice',fill_price,'openedAt',stamp,
          'stopLoss',stop_price,'target',target_price,'status','open','entryEvidence',evidence);
        row.request := row.request || '{"status":"active"}'::jsonb;
      else
        gross := (case when row.position->>'direction'='long' then fill_price-(row.position->>'entryPrice')::double precision else (row.position->>'entryPrice')::double precision-fill_price end)*qty;
        row.position := row.position || jsonb_build_object('status','closed','closedAt',stamp,'exitPrice',fill_price,'exitReason',exit_reason,'exitEvidence',evidence,
          'realizedPnl',gross,'realizedReturnPct',(gross/((row.position->>'entryPrice')::double precision*qty))*100.0::double precision);
        row.request := row.request || '{"status":"completed"}'::jsonb;
      end if;
      row.revision := row.revision+1;
      update private.development_paper_records set request=row.request,position=row.position,revision=row.revision where user_id=actor and request_id=p_request_id;
      insert into private.development_paper_fills(user_id,request_id,phase,quote_id,evidence) values(actor,p_request_id,phase_name,quote.id,evidence);
      insert into private.development_paper_ledger(user_id,request_id,kind,amount) values(actor,p_request_id,phase_name||'_charge',-charges);
      if p_operation in ('close','auto_close') then insert into private.development_paper_ledger(user_id,request_id,kind,amount) values(actor,p_request_id,'realized_pnl',gross); end if;
    else
      if p_details <> '{}'::jsonb then raise exception 'Unexpected transition fields' using errcode='22023'; end if;
      if row.request->>'status' not in ('draft','awaiting_market_data') or
        (p_operation='cancel' and stamp::timestamptz >= (row.request->>'expiresAt')::timestamptz) or
        (p_operation='expire' and stamp::timestamptz < (row.request->>'expiresAt')::timestamptz)
      then return jsonb_build_object('status','invalid_transition'); end if;
      row.request := row.request || case when p_operation='cancel' then jsonb_build_object('status','cancelled','cancelledAt',stamp) else jsonb_build_object('status','expired','expiredAt',stamp) end;
      row.revision:=row.revision+1;
      update private.development_paper_records set request=row.request,revision=row.revision where user_id=actor and request_id=p_request_id;
    end if;
  end if;
  result := jsonb_build_object('status','applied','trading',jsonb_build_object('request',row.request,'position',row.position,'revision',row.revision),'journal',jsonb_build_object('context',row.context,'revision',row.journal_revision));
  insert into private.development_paper_receipts(user_id,mutation_id,request_id,fingerprint,result) values(actor,p_mutation_id,p_request_id,fingerprint,result);
  insert into private.development_paper_audit(user_id,mutation_id,request_id,operation,result_revision) values(actor,p_mutation_id,p_request_id,p_operation,case when p_operation='append_note' then row.journal_revision else row.revision end);
  return result;
end; $$;

-- The actor-parameter core is internal only; identity is derived at each external boundary.
revoke all on function private.apply_development_paper(uuid,text,uuid,uuid,bigint,jsonb) from public,anon,authenticated,service_role;
create or replace function private.mutate_development_paper(p_operation text,p_request_id uuid,p_mutation_id uuid,p_expected_revision bigint,p_details jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_operation='auto_close' then raise exception 'Internal operation' using errcode='22023'; end if;
  return private.apply_development_paper(private.require_development_paper_user(),p_operation,p_request_id,p_mutation_id,p_expected_revision,p_details);
end; $$;
create function private.evaluate_development_paper_quote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare revision bigint; result jsonb;
begin
  if new.phase<>'exit' or new.last_price is null then return new; end if;
  if new.evidence_kind='licensed' then
    perform 1 from private.development_paper_feed_approvals a where a.id=new.ingestion_approval_id and a.enabled and a.user_id=new.user_id and a.instrument=new.instrument and a.valid_until>statement_timestamp() for share;
    if not found then return new; end if;
  end if;
  if exists(select 1 from private.development_paper_quotes q where q.user_id=new.user_id and q.request_id=new.request_id and q.phase='exit' and q.instrument=new.instrument and (q.observed_at,q.id)>(new.observed_at,new.id)) then return new; end if;
  -- Revoked users retain their evidence, but no new automatic operation is authorized.
  if not exists(select 1 from auth.users u join private.development_paper_access a on a.user_id=u.id where u.id=new.user_id and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and a.expires_at>statement_timestamp()) then return new; end if;
  select r.revision into revision from private.development_paper_records r where r.user_id=new.user_id and r.request_id=new.request_id and r.request->>'status'='active';
  if not found then return new; end if;
  result := private.apply_development_paper(new.user_id,'auto_close',new.request_id,new.id,revision,jsonb_build_object('quoteId',new.id));
  if result->>'status' not in ('applied','already_applied','waiting','fill_unavailable','invalid_transition','conflict') then raise exception 'Automatic paper exit failed' using errcode='23514'; end if;
  return new;
end; $$;
revoke all on function private.evaluate_development_paper_quote() from public,anon,authenticated,service_role;
create trigger development_paper_quote_exit after insert on private.development_paper_quotes for each row execute function private.evaluate_development_paper_quote();

-- Empty until an actual provider entitlement is reviewed. Never expose this table to clients.
create table private.development_paper_feed_approvals (
  id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
  instrument jsonb not null check(jsonb_typeof(instrument)='object'),
  provider_reference text not null check(length(btrim(provider_reference)) between 1 and 256),
  rights_reference text not null check(length(btrim(rights_reference)) between 1 and 512),
  evidence_kind text not null check(evidence_kind in ('licensed','fixture')),
  valid_until timestamptz not null check(isfinite(valid_until)), enabled boolean not null default false,
  policy_reference text not null check(length(btrim(policy_reference)) between 1 and 256),
  slippage_bps double precision not null check(slippage_bps>=0 and slippage_bps<10000),
  fixed_charge double precision not null check(fixed_charge>=0 and fixed_charge<=1000000000),
  turnover_charge_bps double precision not null check(turnover_charge_bps>=0 and turnover_charge_bps<10000)
);
create index development_paper_feed_approvals_user_idx on private.development_paper_feed_approvals(user_id);
alter table private.development_paper_quotes add column ingestion_approval_id uuid references private.development_paper_feed_approvals(id) on delete restrict;
create index development_paper_quotes_approval_idx on private.development_paper_quotes(ingestion_approval_id);
alter table private.development_paper_feed_approvals enable row level security;
create policy development_paper_feed_approvals_internal on private.development_paper_feed_approvals for all to authenticated using(false) with check(false);
revoke all on private.development_paper_feed_approvals from public,anon,authenticated,service_role;

-- Server-side ingestion primitive. No HTTP endpoint, service credential or vendor is enabled.
-- Provider adapters must normalize one real observation before calling this boundary.
create function private.ingest_development_paper_quote(p_quote jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare approval private.development_paper_feed_approvals; prior private.development_paper_quotes;
  key uuid; actor uuid; request_key uuid; approval_key uuid; phase_name text; observed timestamptz;
  stamp timestamptz:=date_trunc('milliseconds',clock_timestamp()); fingerprint text;
begin
  if p_quote is null or jsonb_typeof(p_quote) is distinct from 'object' or octet_length(p_quote::text)>16384 or
    (p_quote-array['id','userId','requestId','approvalId','phase','instrument','observedAt','lastPrice','bid','ask'])<>'{}'::jsonb or
    not(p_quote ?& array['id','userId','requestId','approvalId','phase','instrument','observedAt','lastPrice','bid','ask']) or
    jsonb_typeof(p_quote->'lastPrice') is distinct from 'number' or
    (p_quote->'bid'<>'null'::jsonb and jsonb_typeof(p_quote->'bid') is distinct from 'number') or
    (p_quote->'ask'<>'null'::jsonb and jsonb_typeof(p_quote->'ask') is distinct from 'number')
  then raise exception 'Invalid provider observation' using errcode='22023'; end if;
  key:=(p_quote->>'id')::uuid; actor:=(p_quote->>'userId')::uuid; request_key:=(p_quote->>'requestId')::uuid; approval_key:=(p_quote->>'approvalId')::uuid;
  phase_name:=p_quote->>'phase'; observed:=(p_quote->>'observedAt')::timestamptz;
  if key is null or actor is null or request_key is null or approval_key is null or phase_name is null or phase_name not in ('entry','exit') or observed is null or not isfinite(observed) or not((p_quote->>'observedAt') ~ '(Z|[+-][0-9]{2}:[0-9]{2})$') then raise exception 'Invalid provider identity' using errcode='22023'; end if;
  -- Current rights/access are checked even on replay. No stale authorization is resurrected.
  select * into approval from private.development_paper_feed_approvals a where a.id=approval_key and a.user_id=actor and a.instrument=p_quote->'instrument' and a.enabled and a.valid_until>stamp for share;
  if not found or not exists(select 1 from auth.users u join private.development_paper_access a on a.user_id=u.id where u.id=actor and u.is_anonymous is not true and u.raw_app_meta_data->'nivedge_development'='true'::jsonb and a.expires_at>stamp) then raise exception 'Provider entitlement unavailable' using errcode='42501'; end if;
  if approval.evidence_kind='fixture' and not(actor in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002') and exists(select 1 from auth.users u where u.id=actor and u.raw_app_meta_data->>'fixture'='nivedge-m006-http')) then raise exception 'Fixture scope denied' using errcode='42501'; end if;
  if not exists(select 1 from private.development_paper_records r where r.user_id=actor and r.request_id=request_key and r.request#>'{orderDraft,instrument}'=approval.instrument) then raise exception 'Quote scope denied' using errcode='42501'; end if;
  fingerprint:=encode(sha256(convert_to(p_quote::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended('paper-quote:'||key::text,0));
  select * into prior from private.development_paper_quotes q where q.id=key;
  if found then
    if prior.ingestion_fingerprint is distinct from fingerprint then raise exception 'Quote identity mismatch' using errcode='22023'; end if;
    return jsonb_build_object('status','already_ingested','quoteId',key);
  end if;
  stamp:=date_trunc('milliseconds',clock_timestamp());
  if approval.valid_until<=stamp then raise exception 'Provider entitlement expired' using errcode='42501'; end if;
  if observed>stamp or observed<stamp-interval '30 seconds' then raise exception 'Quote is not fresh' using errcode='22023'; end if;
  insert into private.development_paper_quotes(id,user_id,request_id,phase,instrument,source_reference,provenance_reference,evidence_kind,observed_at,received_at,approved_until,last_price,bid,ask,policy_reference,slippage_bps,fixed_charge,turnover_charge_bps,ingestion_fingerprint,ingestion_approval_id)
  values(key,actor,request_key,phase_name,approval.instrument,approval.provider_reference,approval.rights_reference,approval.evidence_kind,observed,stamp,approval.valid_until,
    (p_quote->>'lastPrice')::double precision,(p_quote->>'bid')::double precision,(p_quote->>'ask')::double precision,
    approval.policy_reference,approval.slippage_bps,approval.fixed_charge,approval.turnover_charge_bps,fingerprint,approval.id);
  return jsonb_build_object('status','ingested','quoteId',key);
end; $$;
revoke all on function private.ingest_development_paper_quote(jsonb) from public,anon,authenticated,service_role;

-- One MVCC statement binds portfolio states and request-specific marks together.
create or replace function private.read_development_paper_portfolio() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare actor uuid; result jsonb;
begin
  actor:=private.require_development_paper_user();
  with candidates as materialized (
    select r.request_id,r.created_at,r.request,r.position,r.revision
    from private.development_paper_records r where r.user_id=actor
    order by r.created_at desc,r.request_id desc limit 201
  ), marks as materialized (
    select c.request_id,jsonb_build_object('instrument',q.instrument,'sourceReference',q.source_reference,
      'observedAt',to_char(q.observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'receivedAt',to_char(q.received_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'lastPrice',q.last_price,'bid',q.bid,'ask',q.ask) as quote
    from candidates c join lateral (
      select q.* from private.development_paper_quotes q join private.development_paper_feed_approvals a on a.id=q.ingestion_approval_id
      where q.user_id=actor and q.request_id=c.request_id and q.phase='exit' and q.last_price is not null
        and q.instrument=c.request#>'{orderDraft,instrument}' and q.approved_until>statement_timestamp()
        and q.observed_at>=(c.position->>'openedAt')::timestamptz
        and a.enabled and a.valid_until>statement_timestamp() and a.user_id=actor and a.instrument=q.instrument
        and (q.evidence_kind='licensed' or (actor in ('60000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002') and exists(select 1 from auth.users u where u.id=actor and u.raw_app_meta_data->>'fixture'='nivedge-m006-http')))
      order by q.observed_at desc,q.id desc limit 1
    ) q on c.request->>'status'='active'
  ), budget as (
    select count(*)<=200 and coalesce(sum(octet_length(request::text)+octet_length(coalesce(position,'null'::jsonb)::text)),0)+coalesce((select sum(octet_length(quote::text)) from marks),0)<=2097152 as fits from candidates
  )
  select case when not fits then jsonb_build_object('status','capacity_exceeded') else
    jsonb_build_object('status','ok','evaluatedAt',to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'items',coalesce((select jsonb_agg(jsonb_build_object('request',request,'position',position,'revision',revision) order by created_at desc,request_id desc) from candidates),'[]'::jsonb),
      'quotes',coalesce((select jsonb_agg(jsonb_build_object('requestId',request_id,'quote',quote) order by request_id) from marks),'[]'::jsonb)) end into result from budget;
  return result;
end; $$;
commit;
