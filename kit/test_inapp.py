import asyncio
from playwright.async_api import async_playwright
UAS={'ig_ios':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 340.0.0.22.109 (iPhone15,2; iOS 17_5; en_US; en; scale=3.00; 1179x2556; 621335845)',
     'fb_android':'Mozilla/5.0 (Linux; Android 14; SM-S918U Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.100 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/485.0.0.70.77;]',
     'safari':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        for k,ua in UAS.items():
            ctx=await b.new_context(viewport={'width':390,'height':760},has_touch=True,is_mobile=True,user_agent=ua)
            pg=await ctx.new_page();errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto('http://127.0.0.1:8770/');await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f'./iab_{k}_early.png')
            await pg.wait_for_function('window.done===true',timeout=240000)
            info=await pg.evaluate('JSON.stringify({app:window.__inApp,lite:window.__lite,banner:!document.getElementById("iab").hidden,open:document.getElementById("iabOpen").textContent,href:document.getElementById("iabOpen").getAttribute("href"),ao:window.__tour.stats().ao})')
            await pg.screenshot(path=f'./iab_{k}.png')
            await pg.click('#goWalk');await pg.wait_for_timeout(2500);await pg.screenshot(path=f'./iab_{k}_walk.png')
            print(k,info,'errors',errs);await ctx.close()
        await b.close()
asyncio.run(main())
