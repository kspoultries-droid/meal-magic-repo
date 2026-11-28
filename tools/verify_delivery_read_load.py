"""Bounded authenticated read probe, NOT rider/order write capacity certification.

Run from project root: python3 tools/verify_delivery_read_load.py
Outputs only aggregate measurements and screenshots under /tmp/browser.
No rider presence updates, orders, payments, uploads or role changes permitted.
"""
import asyncio
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context

OUT = Path('/tmp/browser/delivery-verification')
LEVELS = (5, 10, 20, 30, 50)
TABLES = ('orders', 'grocery_cart_orders', 'grocery_list_orders', 'riders', 'delivery_offers')
READ_POST_PATHS = frozenset('/rest/v1/rpc/' + name for name in (
    'has_role', 'my_permissions', 'get_delivery_route_context', 'get_delivery_rider_location',
)) | frozenset(('/functions/v1/delivery-route',))

def permits_read(method, url):
    return method in ('GET', 'HEAD', 'OPTIONS') or (
        method == 'POST' and urlparse(url).path in READ_POST_PATHS
    )

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        blocked = []
        async def guard(route):
            request = route.request
            if not permits_read(request.method, request.url):
                blocked.append({'method': request.method, 'category': 'non-read'})
                await route.abort()
            else:
                await route.continue_()
        await context.route('**/*', guard)
        page = await context.new_page()
        runtime_errors = []
        page.on('pageerror', lambda error: runtime_errors.append(type(error).__name__))
        await page.goto('http://localhost:8080/my-orders', wait_until='networkidle')
        module = '/src/integrations/supabase/client.ts'
        signed_in = await page.evaluate('''async module => {
          const {supabase} = await import(module);
          return Boolean((await supabase.auth.getSession()).data.session?.user?.id);
        }''', module)
        if not signed_in:
            raise RuntimeError('Authenticated state not confirmed; probe refused')
        results = {'scope': 'one authenticated identity, small GET reads only', 'levels': [], 'ui': []}
        for level in LEVELS:
            samples = []
            for _ in range(2):
                batch = await page.evaluate('''async ({module,level,tables}) => {
                  const {supabase} = await import(module);
                  return Promise.all(Array.from({length:level}, async (_,i) => {
                    const table=tables[i % tables.length], start=performance.now();
                    try {
                      const response=await supabase.from(table).select('id').limit(1)
                        .abortSignal(AbortSignal.timeout(15000));
                      return {table, ms:performance.now()-start, ok:!response.error,
                        status:response.status, visibleRows:response.data?.length ?? 0};
                    } catch {
                      return {table, ms:performance.now()-start, ok:false, status:0, visibleRows:0};
                    }
                  }));
                }''', {'module': module, 'level': level, 'tables': TABLES})
                samples.extend(batch)
                await asyncio.sleep(1)
            times = sorted(s['ms'] for s in samples)
            errors = sum(not s['ok'] for s in samples)
            summary = {'concurrent_reads': level, 'requests': len(samples), 'errors': errors,
                       'p50_ms': round(times[len(times)//2]),
                       'p95_ms': round(times[min(len(times)-1, int(len(times)*0.95))]),
                       'max_ms': round(times[-1]),
                       'nonempty_reads': sum(s['visibleRows'] > 0 for s in samples)}
            results['levels'].append(summary)
            print(json.dumps(summary))
            if errors / len(samples) > 0.05 or summary['p95_ms'] > 3000:
                results['stop_reason'] = 'Safety threshold reached; no further escalation'
                break
        for viewport in ({'width': 411, 'height': 709}, {'width': 1280, 'height': 1800}):
            await page.set_viewport_size(viewport)
            for route in ('/my-orders', '/admin', '/restaurant-dashboard', '/rider-dashboard', '/wallet'):
                await page.goto('http://localhost:8080' + route, wait_until='networkidle')
                await page.screenshot(path=str(OUT / f'{viewport["width"]}-{route[1:]}.png'))
                text = await page.locator('body').inner_text()
                results['ui'].append({'requested': route, 'final_path': page.url.split(':8080')[-1],
                    'width': viewport['width'], 'body_chars': len(text),
                    'buttons': await page.get_by_role('button').count(),
                    'lifecycle_writes_not_tested': True})
                print('UI', route, viewport['width'], results['ui'][-1])
        await page.goto('http://localhost:8080/restaurant-dashboard', wait_until='networkidle')
        await page.get_by_role('tab', name='آرڈرز', exact=False).click()
        await page.get_by_role('button', name='🧾 بل', exact=True).first.wait_for()
        await page.get_by_role('button', name='🧾 بل', exact=True).first.click()
        dialog = page.get_by_role('dialog')
        await dialog.wait_for()
        await dialog.screenshot(path=str(OUT / 'actual-order-bill.png'))
        frame = page.frame_locator('iframe')
        await frame.locator('body').wait_for()
        await frame.locator('body').evaluate('(body) => { body.ownerDocument.defaultView.print = () => { body.dataset.printRequested = "yes"; }; }')
        await dialog.get_by_role('button', name='پرنٹ', exact=True).click()
        results['receipt_preview_actual_order'] = {
            'opened_from_bill_button': True,
            'browser_print_requested': await frame.locator('body').get_attribute('data-print-requested') == 'yes',
            'physical_printer_verified': False,
        }
        await dialog.get_by_role('button', name='آرڈرز پر واپس', exact=True).click()
        results['route_check'] = await page.evaluate('''async module => {
          const {supabase} = await import(module);
          const order=await supabase.from('orders').select('id').eq('status','delivering').limit(1);
          if(order.error || !order.data?.length) return {verified:false,reason:'No authorized active food order'};
          const result=await supabase.functions.invoke('delivery-route', {body:{kind:'food', orderId:order.data[0].id}});
          if(result.error) {
            const response=result.error.context;
            let data={}; try { data=await response?.json(); } catch {}
            return {verified:true,status:response?.status ?? 0,error:data.error ?? result.error.name,
              unavailable:data.unavailable ?? null, coordinates:0};
          }
          return {verified:true,status:200,unavailable:result.data?.unavailable ?? null,
            coordinates:result.data?.coordinates?.length ?? 0};
        }''', module)
        results['receipt_raster_sizes'] = await page.evaluate('''async () => {
          const {supabase}=await import('/src/integrations/supabase/client.ts');
          const {receiptLines,receiptPng}=await import('/src/lib/receiptImage.ts');
          const order=await supabase.from('orders').select('id,created_at,total_amount,delivery_fee,payment_method,order_items(name,quantity,price)').eq('status','delivering').limit(1);
          if(order.error || !order.data?.length) return {verified:false};
          await document.fonts.ready;
          const results=[];
          for(const width of [384,576]) {
            const image=new Image(); image.src=receiptPng(receiptLines(order.data[0],'bill'),width);
            await image.decode();
            results.push({width:image.naturalWidth,height:image.naturalHeight,physical_output:false});
          }
          return results;
        }''')
        print('FLOW', json.dumps({key:results[key] for key in ('receipt_preview_actual_order','route_check','receipt_raster_sizes')}))
        results['blocked_mutations'] = len(blocked)
        results['runtime_error_count'] = len(runtime_errors)
        (OUT / 'results.json').write_text(json.dumps(results, indent=2))
        await browser.close()

if __name__ == '__main__':
    asyncio.run(main())