import {cases} from '../mobile-cases.mjs';

export async function admin(page, step) {
  const user = {id:'eval-admin',username:'Eval Admin',role:'platform_admin',email:'admin@example.test'};
  const customer = {id:'eval-customer',username:'Sample Buyer',role:'customer',email:'buyer@example.test',created_at:'2025-01-01'};
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    const data = path === '/api/profile' ? {user} : path === '/api/admin/users' ? {users:[customer]} : {};
    return route.fulfill({json:data});
  });
  await page.addInitScript(user => localStorage.setItem('easycart.session',JSON.stringify({user,token:'eval-fixture'})),user);
  await step(cases.admin[0], async () => {
    await page.goto('http://127.0.0.1:8081/admin/users');
    await page.getByText(customer.username,{exact:true}).waitFor();
  });
  const search = page.getByPlaceholder('Search name or email');
  await step(cases.admin[1], async () => {
    await search.fill(customer.email);
    await page.getByText(customer.username,{exact:true}).waitFor();
  });
  await step(cases.admin[2], async () => {
    await search.fill('no-matching-user');
    await page.getByText('Nobody matches.',{exact:true}).waitFor();
  });
}

export async function delivery(page, step) {
  await step(cases.delivery[0], async () => {
    await page.goto('http://127.0.0.1:8081/login');
    await page.getByRole('link',{name:'Become a delivery partner'}).click();
    await page.getByText('Deliver with Easy Cart',{exact:true}).waitFor();
  });
  await step(cases.delivery[1], async () => {
    await page.getByText(/An admin checks them before you can go online/).waitFor();
    await page.getByText('Full name (as on your licence)',{exact:true}).waitFor();
  });
  await step(cases.delivery[2], async () => {
    await page.getByRole('link',{name:'Sign in',exact:true}).click();
    await page.waitForURL('**/login');
    await page.getByRole('textbox',{name:'Email address',exact:true}).waitFor();
  });
}
