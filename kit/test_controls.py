import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        errs=[]
        for W,H,mob in [(390,844,True),(1280,720,False)]:
            ctx=await b.new_context(viewport={'width':W,'height':H},has_touch=mob,is_mobile=mob)
            pg=await ctx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e)))
            await pg.goto('http://127.0.0.1:8770/'); await pg.wait_for_function('window.done===true',timeout=240000)
            await pg.click('#goWalk'); await pg.wait_for_timeout(2500)
            tag='m' if mob else 'd'
            await pg.screenshot(path=f'./c_{tag}1.png')
            P0=await pg.evaluate('JSON.stringify(window.__tour.P)')
            if mob:
                bb=await pg.locator('#joy').bounding_box(); cx,cy=bb['x']+bb['width']/2,bb['y']+bb['height']/2
                await pg.mouse.move(cx,cy); await pg.mouse.down(); await pg.mouse.move(cx,cy-55,steps=4)
                bl=await pg.locator('#joyL').bounding_box(); 
                await pg.wait_for_timeout(1200); await pg.screenshot(path=f'./c_{tag}2.png'); await pg.mouse.up()
                P1=await pg.evaluate('JSON.stringify(window.__tour.P)')
                lx,ly=bl['x']+bl['width']/2,bl['y']+bl['height']/2
                await pg.mouse.move(lx,ly); await pg.mouse.down(); await pg.mouse.move(lx+50,ly,steps=4); await pg.wait_for_timeout(900); await pg.mouse.up()
                P2=await pg.evaluate('JSON.stringify(window.__tour.P)')
                await pg.click('#helpBtn'); await pg.wait_for_timeout(600); await pg.screenshot(path=f'./c_{tag}3.png')
            else:
                await pg.keyboard.down('Shift'); await pg.keyboard.down('w'); await pg.wait_for_timeout(900); await pg.keyboard.up('w'); await pg.keyboard.up('Shift')
                P1=await pg.evaluate('JSON.stringify(window.__tour.P)')
                await pg.keyboard.press('f'); await pg.wait_for_timeout(1200)
                P2=await pg.evaluate('JSON.stringify(window.__tour.P)')
                await pg.keyboard.press('h'); await pg.wait_for_timeout(600); await pg.screenshot(path=f'./c_{tag}3.png')
            print(tag,'start',P0); print(tag,'after move',P1); print(tag,'after look/floor',P2)
            await ctx.close()
        print('errors',errs); await b.close()
asyncio.run(main())
