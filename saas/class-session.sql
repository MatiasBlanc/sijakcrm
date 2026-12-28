-- Add per-occurrence notes and per-booking attendance. Existing classes/reservations remain intact.
begin;
alter table public.crm_classes add column if not exists session_notes text not null default ''
  check (char_length(session_notes) <= 5000);
alter table public.crm_classes add column if not exists session_tags text[] not null default '{}'
  check (cardinality(session_tags) <= 4 and session_tags <@ array['Tul','Combate','Físico','Defensa']::text[]);
alter table public.crm_bookings add column if not exists attendance_status text not null default 'unmarked'
  check (attendance_status in ('unmarked','present','absent'));
-- Existing tenant SELECT policies remain unchanged. Writes are made only via scoped, role-checked backend.
notify pgrst,'reload schema';
commit;
