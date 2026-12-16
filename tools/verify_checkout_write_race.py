"""Authorized prelaunch write probe. Requires a reviewed /tmp manifest and session.

Manifest: {"authorized_test_data": true, "concurrency": 30, "expected_successes": 1,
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
    expected = config.get('expected_successes')
    if type(expected) is not int or not 0 <= expected <= level:
        raise ValueError('Reviewed remaining slots required as expected_successes')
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


def assert_integrity(config, result):
    """Fail closed: transport errors are not successful limit enforcement."""
    requests = result.get('requests', [])
    if len(requests) != config['concurrency']:
        raise AssertionError('Incomplete request evidence; stop load escalation')
    successes = [request for request in requests if request.get('ok') is True]
    if len(successes) != config['expected_successes']:
        raise AssertionError(
            f"Expected {config['expected_successes']} successes, got {len(successes)}; "
            'stop load escalation and retain IDs for authorized cleanup')
    ids = [request.get('id') for request in successes]
    if any(not isinstance(order_id, str) or not order_id for order_id in ids):
        raise AssertionError('Successful checkout missing order ID')
    if len(set(ids)) != len(ids):
        raise AssertionError('Duplicate returned IDs; distinct orders not verified')
    for request in requests:
        if request.get('ok') is not True and 'زیادہ سے زیادہ' not in (request.get('error') or ''):
            raise AssertionError('Non-limit failure; capacity enforcement not verified')


async def run(config, output):
    from playwright.async_api import async_playwright, expect
    from lovable_playwright_defaults import signed_in_context
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser)
        page = await context.new_page()
        await page.goto('http://localhost:8080/my-orders', wait_until='domcontentloaded')
        await expect(page.get_by_role('heading').first).to_be_visible()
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
        await page.reload(wait_until='domcontentloaded')
        await page.screenshot(path=str(output.with_suffix('.png')))
        print(json.dumps({k: result[k] for k in ('marker', 'concurrency', 'successes')}))
        await browser.close()
    assert_integrity(config, result)
    print('Checkout response integrity passed; persisted readback and authorized cleanup still required')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('manifest', type=Path)
    parser.add_argument('--output', type=Path, default=Path('/tmp/browser/checkout-write-results.json'))
    args = parser.parse_args()
    asyncio.run(run(validate_manifest(json.loads(args.manifest.read_text())), args.output))