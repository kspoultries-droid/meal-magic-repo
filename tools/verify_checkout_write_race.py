"""Authorized prelaunch write probe. Requires a reviewed /tmp manifest and session.

Manifest: {"authorized_test_data": true, "concurrency": 30,
           "fixtures": [{"rpc": "create_order", "args": {...}}]}
Creates real orders; never weakens permissions or automatically deletes evidence.
Run cleanup with existing authorized cancellation actions using returned order IDs.
"""
import argparse
import asyncio
import json
from pathlib import Path


def validate_manifest(config):
    if config.get('authorized_test_data') is not True:
        raise ValueError('Explicit authorization for test data required')
    level = config.get('concurrency')
    if type(level) is not int or not 1 <= level <= 30:
        raise ValueError('Probe concurrency must be 1 through 30')
    fixtures = config.get('fixtures')
    if not isinstance(fixtures, list) or not fixtures:
        raise ValueError('Reviewed checkout fixtures required')
    for fixture in fixtures:
        if fixture.get('rpc') not in ('create_order', 'create_shop_order'):
            raise ValueError('Only canonical checkout actions allowed')
        args = fixture.get('args', {})
        if not isinstance(args, dict) or not args.get('_delivery_address'):
            raise ValueError('Reviewed delivery address required')
        if args.get('_delivery_lat') is None or args.get('_delivery_lng') is None:
            raise ValueError('Reviewed destination pins required')
    return config


async def run(config, output):
    from playwright.async_api import async_playwright
    from lovable_playwright_defaults import signed_in_context
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        await page.goto('http://localhost:8080/my-orders', wait_until='networkidle')
        result = await page.evaluate('''async config => {
          const {supabase:s}=await import('/src/integrations/supabase/client.ts');
          const session=(await s.auth.getSession()).data.session;
          if(!session) throw Error('Authenticated session required');
          const marker='QA-RACE-'+Date.now();
          const requests=await Promise.all(Array.from({length:config.concurrency},async(_,i)=>{
            const fixture=config.fixtures[i%config.fixtures.length];
            const start=performance.now();
            const r=await s.rpc(fixture.rpc,{...fixture.args,_notes:marker});
            return {ok:!r.error,id:r.data,error:r.error?.message??null,
              ms:Math.round(performance.now()-start)};
          }));
          return {marker,concurrency:config.concurrency,
            successes:requests.filter(r=>r.ok).length,requests};
        }''', config)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(result, indent=2))
        await page.reload(wait_until='networkidle')
        await page.screenshot(path=str(output.with_suffix('.png')))
        print(json.dumps({k: result[k] for k in ('marker', 'concurrency', 'successes')}))
        await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--output', type=Path, default=Path('/tmp/browser/checkout-write-results.json'))
    args = parser.parse_args()
    asyncio.run(run(validate_manifest(json.loads(args.manifest.read_text())), args.output))