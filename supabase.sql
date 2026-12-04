-- LUCKY BOX sandbox schema. Keep the service-role key on Vercel only.
create extension if not exists pgcrypto;

create table if not exists public.lb_payments (
  id uuid primary key,
  phone text not null,
  amount integer not null check (amount > 0),
  status text not null default 'initiated' check (status in ('initiated','pending','paid','failed')),
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt text unique,
  failure_reason text,
  round_id uuid,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists public.lb_rounds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.lb_payments(id),
  status text not null default 'ready' check (status in ('ready','completed')),
  outcomes integer[] not null check (array_length(outcomes,1)=6),
  selected_box integer check (selected_box between 0 and 5),
  reward_amount integer,
  created_at timestamptz not null default now(),
  selected_at timestamptz,
  constraint outcomes_three_zero_three_positive check (
    array_length(outcomes,1)=6
    and 0 <= all(outcomes)
    and cardinality(array_positions(outcomes,0))=3
  )
);

alter table public.lb_payments enable row level security;
alter table public.lb_rounds enable row level security;
-- No public policies. Only server-side service-role API code can read/write.

create or replace function public.lb_select_box(p_round_id uuid,p_box_index integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.lb_rounds%rowtype;
  reward integer;
begin
  if p_box_index < 0 or p_box_index > 5 then
    return jsonb_build_object('ok',false,'message','Invalid box.');
  end if;

  update public.lb_rounds
     set selected_box=p_box_index,
         reward_amount=outcomes[p_box_index+1],
         status='completed',
         selected_at=now()
   where id=p_round_id and status='ready' and selected_box is null
   returning * into r;

  if not found then
    return jsonb_build_object('ok',false,'message','This round has already been opened.');
  end if;

  reward := r.reward_amount;
  return jsonb_build_object('ok',true,'reward_amount',reward);
end;
$$;

revoke all on function public.lb_select_box(uuid,integer) from public, anon, authenticated;
grant execute on function public.lb_select_box(uuid,integer) to service_role;

create index if not exists lb_payments_status_idx on public.lb_payments(status);
create index if not exists lb_rounds_payment_idx on public.lb_rounds(payment_id);
