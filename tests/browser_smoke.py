from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os,threading
from playwright.sync_api import sync_playwright
from hunt_browser import check_hunt
root=Path(__file__).resolve().parents[1]
os.chdir(root)
out=root/'browser-checks'
out.mkdir(exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None)
 errors=[]
 for w in [1280,375]:
  page=b.new_page(viewport=dict(width=w,height=870));page.on('pageerror',lambda err:errors.append(str(err)))
  page.route('**/lightkeeper/data/lights.json',lambda r:r.fulfill(json={'retrieved':'2026-12-20','attribution':'Test data','lights':[dict(id='atl-487',section='test',name='Peggy Point',number=487,colour='R',durations=[1.5,3.5])],'sections':{'test':dict(area='Atlantic',url='https://notmar.gc.ca/')}}))
  page.goto('http://127.0.0.1:%s/dist/'%server.server_port)
  page.wait_for_selector('#modem')
  assert '1.5 s' in page.inner_text('#answer')
  page.click('[data-mode=coast]');page.click('#load');page.wait_for_selector('#matches li')
  assert 'Peggy Point' in page.inner_text('#matches')
  page.select_option('#track','1')
  assert '0 timing' in page.inner_text('#matchStatus')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.screenshot(path=str(out/f'{w}.png'),full_page=True)
  check_hunt(page,out,w)
 b.close()
 assert not errors,errors
server.shutdown()
