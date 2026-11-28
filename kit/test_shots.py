import sys, json, asyncio
from playwright.async_api import async_playwright
SHOTS=json.load(open(sys.argv[1])) if sys.argv[1].endswith(".json") else json.loads(sys.argv[1]); W,H=int(sys.argv[2]),int(sys.argv[3]); mobile=W<700
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':W,'height':H},device_scale_factor=1,has_touch=mobile,is_mobile=mobile)
        errs=[]; pg.on('pageerror',lambda e:errs.append('PAGEERROR '+str(e))); pg.on('console',lambda m:errs.append(m.type+': '+m.text) if m.type in('error','warning') and 'GPU stall' not in m.text and 'GL Driver' not in m.text else None)
        await pg.goto('http://127.0.0.1:8770/')
        try: await pg.wait_for_function('window.done===true',timeout=240000)
        except Exception as e: print('TIMEOUT', await pg.evaluate("document.getElementById('load').textContent"))
        print('errors:',errs[:10])
        print('validate:',await pg.evaluate('window.__tour?JSON.stringify(window.__tour.validate()):"nohook"'))
        for s in SHOTS:
            if s.get('js'): await pg.evaluate(s['js'])
            await pg.wait_for_timeout(s.get('wait',2500)); await pg.screenshot(path='./'+s['out']); print('shot',s['out'])
        print('stats',await pg.evaluate('window.__tour?JSON.stringify(window.__tour.stats()):""'))
        print('errors end:',errs[:10]); await b.close()
asyncio.run(main())
