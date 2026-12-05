-- Exercise order creation and forced insert failure against a disposable PostgreSQL database.
begin;
insert into users(id,username,email,phone_number,password_hash) values ('buyer','buyer','buyer@example.test','123','test');
insert into tenants(id,name,slug,owner_id) values ('shop','Shop','shop','buyer');
insert into products(id,tenant_id,name,price,sku,stock_quantity,variants)
values ('item','shop','Test item',10,'item',3,'[{"label":"M","stock":2}]');
do $$
declare
  payload jsonb := '{"id":"order","tenant_id":"shop","customer_id":"buyer","items":[{"product_id":"item","quantity":1},{"product_id":"item","variant_label":"M","quantity":1}],"total":20,"payment_method":"cash_on_delivery","fulfillment_method":"pickup","delivery_fee":0,"discount_amount":0}';
  result jsonb;
begin
  result := checkout_order(payload);
  if result->>'status' is distinct from 'pending' then raise exception 'Missing saved order'; end if;
  begin
    perform checkout_order(payload);
    raise exception 'Duplicate order unexpectedly saved';
  exception when unique_violation then null;
  end;
  if not exists(select from products where id='item' and stock_quantity=2 and variants->0->>'stock'='1')
    or (select count(*) from orders where tenant_id='shop') <> 1 then
    raise exception 'Failed insert changed inventory or order count';
  end if;
end;
$$;
rollback;
