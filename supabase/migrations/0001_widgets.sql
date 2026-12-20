-- MIORA: widget tablosu, erişim izinleri ve satır düzeyi güvenlik (RLS).
-- Supabase > SQL Editor içinde bir kez çalıştırılır. Tamamı tek işlemdir: hata olursa hiçbir şey değişmez.
begin;

create table public.widgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null,
  config jsonb not null,
  position jsonb not null,
  size jsonb not null,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- İzin listesi: shared/widgets.ts ile aynı yedi tür.
  constraint widgets_type_allowed check (type in ('note', 'todo', 'countdown', 'pomodoro', 'clock', 'link', 'progress')),
  constraint widgets_config_shape check (jsonb_typeof(config) = 'object' and octet_length(config::text) <= 65536),
  constraint widgets_position_shape check (jsonb_typeof(position) = 'object' and octet_length(position::text) <= 512),
  constraint widgets_size_shape check (jsonb_typeof(size) = 'object' and octet_length(size::text) <= 512)
);

create index widgets_user_created_idx on public.widgets (user_id, created_at);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end
$$;
revoke all on function public.touch_updated_at() from public, anon, authenticated;

create trigger widgets_touch before update on public.widgets
for each row execute function public.touch_updated_at();

-- RLS: her kullanıcı yalnızca kendi satırlarını görür ve değiştirir.
alter table public.widgets enable row level security;

create policy "kendi kartlarini okur" on public.widgets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "kendi adina kart ekler" on public.widgets
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "kendi kartini gunceller" on public.widgets
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "kendi kartini siler" on public.widgets
  for delete to authenticated using ((select auth.uid()) = user_id);

-- İzinler: giriş yapmamış ziyaretçinin hiçbir yetkisi yok. Kartın sahibi ve kimliği sonradan değiştirilemez.
revoke all on table public.widgets from public, anon, authenticated;
grant select, delete on table public.widgets to authenticated;
grant insert (id, user_id, type, config, position, size, pinned) on table public.widgets to authenticated;
grant update (type, config, position, size, pinned) on table public.widgets to authenticated;

commit;
