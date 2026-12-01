-- İç inceleme sırasında yazılan notlar müşteriye gösterilmez
alter table annotations add column internal boolean not null default false;
