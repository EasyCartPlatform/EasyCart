-- Apply before deploying the API that calls checkout_order.
begin;
create or replace function public.checkout_order(payload jsonb) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, public as $$
declare
  purchase public.orders := jsonb_populate_record(null::public.orders, payload);
  product public.products;
  item jsonb;
  qty integer;
  idx integer;
  label text;
  remaining integer;
begin
  for item in select value from jsonb_array_elements(purchase.items) order by value->>'product_id' loop
    qty := (item->>'quantity')::integer;
    label := nullif(item->>'variant_label', '');
    select * into product from public.products
      where id = item->>'product_id' and tenant_id = purchase.tenant_id and is_active for update;
    if not found or qty is null or qty <= 0 then raise exception 'Invalid cart item'; end if;
    if label is null then
      if product.stock_quantity < qty then raise exception 'Insufficient stock for %', product.name; end if;
      update public.products set stock_quantity = stock_quantity - qty, updated_at = now() where id = product.id;
    else
      select (n - 1)::integer, (v->>'stock')::integer - qty into idx, remaining
        from jsonb_array_elements(product.variants) with ordinality as variants(v,n)
        where v->>'label' = label limit 1;
      if remaining is null or remaining < 0 then raise exception 'Insufficient stock for % (%)', product.name, label; end if;
      update public.products set variants = jsonb_set(variants, array[idx::text,'stock'], to_jsonb(remaining)),
        updated_at = now() where id = product.id;
    end if;
  end loop;
  insert into public.orders(id,tenant_id,customer_id,items,total,payment_method,fulfillment_method,
    delivery_address,delivery_fee,delivery_code,coupon_code,discount_amount)
  values(purchase.id,purchase.tenant_id,purchase.customer_id,purchase.items,purchase.total,purchase.payment_method,
    purchase.fulfillment_method,purchase.delivery_address,purchase.delivery_fee,purchase.delivery_code,
    purchase.coupon_code,purchase.discount_amount) returning * into purchase;
  return to_jsonb(purchase);
end;
$$;
revoke all on function public.checkout_order(jsonb) from public, anon, authenticated;
grant execute on function public.checkout_order(jsonb) to service_role;
commit;
