import asyncio, json, sys
from playwright.async_api import async_playwright
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
JS = r"""async()=>{
 for(let i=0;i<20&&!document.querySelector('h1');i++)await new Promise(r=>setTimeout(r,400));
 for(let i=0;i<10&&!document.querySelector('button[data-item-id^="phone"],button[data-item-id="address"]');i++)await new Promise(r=>setTimeout(r,400));
 const g=t=>{const e=document.querySelector(t);return e?e.innerText.trim():null};
 const p=document.querySelector('button[data-item-id^="phone"]');
 return {name:g('h1'), phone: p ? p.getAttribute('data-item-id').replace('phone:tel:','') : null, closed: !!document.body.innerText.match(/Kalıcı olarak kapalı|Permanently closed/)};
}"""
async def one(ctx, pid):
    pg = await ctx.new_page()
    try:
        await pg.goto(f"https://www.google.com/maps/place/?q=place_id:{pid}&hl=tr", timeout=45000)
        return await pg.evaluate(JS)
    except Exception as e:
        return {"err": str(e)[:80]}
    finally:
        await pg.close()
async def main(items):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox","--lang=tr-TR"])
        ctx = await b.new_context(locale="tr-TR", user_agent=UA, viewport={"width":1200,"height":850})
        sem = asyncio.Semaphore(2)
        async def run(it):
            async with sem:
                r = await one(ctx, it["pid"]); r["id"] = it["id"]; print(json.dumps(r, ensure_ascii=False), flush=True)
        await asyncio.gather(*(run(it) for it in items))
        await b.close()
items = json.load(open(sys.argv[1]))
asyncio.run(main(items))
