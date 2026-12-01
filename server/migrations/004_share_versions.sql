-- Müşteriye hangi versiyonların gönderildiğinin kaydı
create table share_links_versions (
  asset_id uuid not null references assets(id) on delete cascade,
  version_id uuid not null references asset_versions(id) on delete cascade,
  sent_by uuid references users(id),
  sent_at timestamptz not null default now(),
  primary key (asset_id, version_id)
);
