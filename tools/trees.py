import base64,json
from playwright.sync_api import sync_playwright
T={'aspen':('Aspen Medium',''),'oak':('Oak Medium',''),'ash':('Ash Medium',''),'pine':('Pine Medium',''),'bush':('Bush 1',''),'bush2':('Bush 2','')}
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page();g.on('console',lambda m:print(m.text[:200]));g.on('pageerror',lambda m:print(m))
  g.goto('http://localhost:8123/trees.html');g.wait_for_function('window.ok',timeout=60000)
  o={}
  for k,(n,m) in T.items():
    r=g.evaluate('([a,b])=>make(a,b)',[n,m]);print(k,r['b']['n'],r['l']['n']);o[k]=r
  json.dump(o,open('trees.json','w'))
