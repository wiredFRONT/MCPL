"""Optional: turn the harness's SVG cards into PNGs for posting. Needs Playwright. Usage: python3 tools/harness/png.py <area folder>"""
import asyncio, pathlib, sys
from playwright.async_api import async_playwright

async def main(area):
    cards = sorted(pathlib.Path(area).glob("cases/*/out/card.svg")) + sorted(pathlib.Path(area).glob("out/summary.svg"))
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={"width": 1200, "height": 630})
        for svg in cards:
            await page.goto(svg.resolve().as_uri())
            await page.screenshot(path=str(svg.with_suffix(".png")))
            print(svg.with_suffix(".png"))
        await browser.close()

asyncio.run(main(sys.argv[1]))
