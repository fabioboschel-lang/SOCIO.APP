-- Las tres claves de planilla y los estilos existentes mantienen su formato.
alter table public.sociostyle
  add column if not exists apariencia jsonb;

comment on column public.sociostyle.apariencia is
  'Opciones de apariencia versionadas para el editor y la página pública del evento.';
