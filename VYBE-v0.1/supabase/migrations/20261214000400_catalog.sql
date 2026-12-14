-- =====================================================================
-- VYBE! · Catálogo base (datos estructurales, no de demostración)
-- =====================================================================

insert into public.cities (id, name, region, center_lat, center_lng, default_zoom) values
  ('granada', 'Granada', 'Andalucía', 37.1773, -3.5986, 14)
on conflict (id) do nothing;

-- Colores oficiales de categoría (fijos). «Destacados» no es categoría:
-- es un filtro (events.is_featured) y conserva el color de su categoría.
insert into public.categories (id, name, color, sort) values
  ('musica',     'Música',     '#245BFF', 1),
  ('arte',       'Arte',       '#FFE000', 2),
  ('naturaleza', 'Naturaleza', '#39E75F', 3),
  ('talleres',   'Talleres',   '#FF6900', 4),
  ('cine',       'Cine',       '#FF2DAA', 5)
on conflict (id) do update set name = excluded.name, color = excluded.color, sort = excluded.sort;

insert into public.collections (id, name, category_id, description, sort) values
  ('musica',     'Música y conciertos', 'musica',     'Directos, salas y escenarios.', 1),
  ('cine',       'Cine',                'cine',       'Proyecciones, ciclos y estrenos.', 2),
  ('arte',       'Arte y exposiciones', 'arte',       'Museos, galerías y muestras.', 3),
  ('naturaleza', 'Rutas y naturaleza',  'naturaleza', 'Senderos, miradores y aire libre.', 4),
  ('dj',         'Sesiones DJ',         'musica',     'Cabinas, clubs y noches largas.', 5),
  ('talleres',   'Talleres',            'talleres',   'Aprender haciendo.', 6)
on conflict (id) do update set name = excluded.name, category_id = excluded.category_id, sort = excluded.sort;
