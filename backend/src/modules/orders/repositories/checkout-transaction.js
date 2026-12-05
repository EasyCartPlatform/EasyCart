// Commits product reservations and the new order together.
import { DB_PROVIDER } from '../../../env.js';
import { get_supabase } from '../../../platform/db/db.js';
import { AppError } from '../../../platform/shared/app-error.js';
import { Product } from '../../products/repositories/product-model.js';
import { Order } from './order-model.js';
import { plan_stock_change } from '../lib/order-rules.js';

export async function reserve_and_insert(order) {
  if (DB_PROVIDER === 'supabase') {
    const { data, error } = await get_supabase().rpc('checkout_order', { payload: order });
    if (error?.code === 'P0001') throw new AppError(error.message, 400);
    if (error) throw error;
    return data;
  }
  return Order.db.transaction(async (session) => {
    const ids = [...new Set(order.items.map(item => item.product_id))].sort();
    for (const id of ids) {
      const filter = { id, tenant_id: order.tenant_id, is_active: true };
      const product = await Product.findOne(filter).session(session).lean();
      if (!product) throw new AppError('A product in your cart is no longer available', 400);
      const plan = plan_stock_change(product, order.items.filter(item => item.product_id === id), -1);
      if (plan.problem) throw new AppError(plan.problem, 400);
      await Product.updateOne(filter, { ...plan, updated_at: new Date() }, { session });
    }
    const [saved] = await Order.create([order], { session });
    return saved.toObject();
  });
}
