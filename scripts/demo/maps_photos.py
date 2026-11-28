#!/usr/bin/env python3
"""Fetch a Google Maps place's info + photo ids with headless Chrome.
Usage: python3 maps_photos.py <place_id>   -> JSON on stdout
"""
import asyncio, json, sys
from playwright.async_api import async_playwright

UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
JS = r"""async()=>{
 for(let i=0;i<24&&!document.querySelector('button[data-item-id="address"]');i++)await new Promise(r=>setTimeout(r,500));
 const g=t=>{const e=document.querySelector(t);return e?e.innerText.trim():null};
 const hrs=[...document.querySelectorAll('table tr')].map(r=>r.innerText.replace(/\s+/g,' ')).slice(0,7);
 const links=[...document.querySelectorAll('a[href]')].map(a=>a.href);
 const info={name:g('h1'),cat:g('button[jsaction*="category"]'),addr:g('button[data-item-id="address"]'),
  phone:g('button[data-item-id^="phone"]'),hours:hrs,instagram:links.find(h=>/instagram\.com\//.test(h))||null};
 const b=document.querySelector('button[aria-label$="fotoğrafı"],button[aria-label^="Fotoğraf"],button[jsaction*="heroHeaderImage"]');if(b)b.click();
 await new Promise(r=>setTimeout(r,3500));
 const sc=[...document.querySelectorAll('div')].filter(d=>d.scrollHeight>d.clientHeight+200&&getComputedStyle(d).overflowY!='visible');
 for(const s of sc){for(let i=0;i<5;i++){s.scrollBy(0,2000);await new Promise(r=>setTimeout(r,700));}}
 const ids=new Set();
 const add=u=>{const m=u.match(/googleusercontent\.com\/(gps-cs-s|p)\/([^=]+)/);if(m)ids.add(m[1]+'/'+m[2])};
 document.querySelectorAll('[style*="googleusercontent"]').forEach(e=>add(e.getAttribute('style')));
 document.querySelectorAll('img[src*="googleusercontent"]').forEach(i=>add(i.src));
 return {...info,photos:[...ids].slice(0,40)};
}"""

async def main(pid):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True,
                                    args=["--no-sandbox", "--lang=tr-TR"])
        ctx = await b.new_context(locale="tr-TR", user_agent=UA, viewport={"width": 1280, "height": 900})
        pg = await ctx.new_page()
        await pg.goto(f"https://www.google.com/maps/place/?q=place_id:{pid}&hl=tr", timeout=60000)
        out = await pg.evaluate(JS)
        await b.close()
    print(json.dumps(out, ensure_ascii=False))

asyncio.run(main(sys.argv[1]))
