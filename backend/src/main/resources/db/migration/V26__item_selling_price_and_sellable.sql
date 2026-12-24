alter table items
    add column if not exists selling_price numeric(15, 2),
    add column if not exists sellable boolean not null default true;
