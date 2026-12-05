import { mobileCases } from '../mobile-cases.mjs';

export async function mobile(page, step) {
  await step(mobileCases[0], async () => {
    await page.goto('http://127.0.0.1:8081/login');
    await page.getByText('Sign in to Easy Cart', { exact: true }).waitFor();
    await page.getByRole('textbox',{name:'Email address',exact:true}).waitFor();
    await page.getByPlaceholder('Password', {exact:true}).waitFor();
  });
  await step(mobileCases[1], async () => {
    await page.evaluate(() => {
      const originalFetch = window.fetch.bind(window);
      window.loginAttempts = 0;
      window.fetch = (url, options) => {
        if (!String(url).endsWith('/api/login')) return originalFetch(url, options);
        window.loginAttempts++;
        return new Promise(resolve => {
          window.finishLogin = () => resolve(Response.json({error:'Synthetic sign-in rejected'}, {status:401}));
        });
      };
    });
    const password = page.getByPlaceholder('Password', {exact:true});
    await password.fill('synthetic-test');
    await password.press('Enter');
    if (await page.evaluate(() => window.loginAttempts)) throw Error('Submitted without an email');
  });
  await step(mobileCases[2], async () => {
    const password = page.getByPlaceholder('Password', {exact:true});
    await page.getByPlaceholder('Email address').fill('eval@example.test');
    await password.press('Enter');
    await page.waitForFunction(() => window.loginAttempts === 1);
    await password.press('Enter');
    if (await page.evaluate(() => window.loginAttempts) !== 1) throw Error('Submitted twice');
  });
  await step(mobileCases[3], async () => {
    await page.evaluate(() => window.finishLogin());
    await page.getByText('Synthetic sign-in rejected', {exact:true}).waitFor();
  });
  await step(mobileCases[4], async () => {
    await page.getByRole('link', { name: 'Create an account' }).click();
    await page.getByPlaceholder('10 digits').waitFor();
    if (new URL(page.url()).pathname !== '/register') throw Error('Expected /register');
  });
  await step(mobileCases[5], async () => {
    await page.getByRole('link', {name:'Log in'}).click();
    await page.waitForURL('**/login');
    await page.getByRole('textbox',{name:'Email address',exact:true}).waitFor();
  });
}
