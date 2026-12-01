-- STORAGE=db için: dosyalar veritabanında saklanır (disk sunmayan ücretsiz bulut planları)
create table file_blobs (
  key text primary key,
  mime text not null,
  data bytea not null,
  created_at timestamptz not null default now()
);
