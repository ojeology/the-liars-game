import time, os
from playwright.sync_api import sync_playwright
URL = 'file:///home/user/sandbox/dist/index.html'
OUT = '/home/user/sandbox/deliverables/screenshots'
CLICK = """(label) => {
  const q = label.toLowerCase();
  const all = [...document.querySelectorAll('button')];
  const b = all.find(x => x.textContent.trim().toLowerCase().includes(q)) || all.find(x => (x.getAttribute('aria-label') || '').toLowerCase().includes(q));
  if (b) { b.click(); return true; } return false;
}"""
def shot(page, name):
    t = time.time(); page.screenshot(path=f'{OUT}/{name}.png', timeout=170000)
    print('shot', name, round(time.time() - t, 1), flush=True)
def click(page, label):
    print('click', label, page.evaluate(CLICK, label), flush=True); time.sleep(1.5)
with sync_playwright() as p:
    env = dict(os.environ)
    env['LD_LIBRARY_PATH'] = os.popen("find $HOME/libs2 -name '*.so*' -printf '%h\\n' | sort -u | tr '\\n' ':'").read().strip()
    b = p.chromium.launch(executable_path='/tmp/chromium', env=env, headless=True, args=['--no-sandbox', '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'])
    page = b.new_page(viewport={'width': 960, 'height': 540})
    page.set_default_timeout(120000)
    page.goto(URL, timeout=120000); time.sleep(5)
    click(page, 'PLAY NOW'); time.sleep(4)
    click(page, 'Campaign'); click(page, 'Training grounds'); time.sleep(3)
    shot(page, '05-race-intro'); time.sleep(10)
    shot(page, '06-race-driving')
    for power, name in [('Plasma Shield', 'shield'), ('Energy Blast', 'blast')]:
        click(page, 'Toggle training power picker'); click(page, 'Load ' + power)
        page.keyboard.press('e'); time.sleep(0.5)
        shot(page, f'07-power-{name}'); time.sleep(2)
    b.close()
print('DONE', flush=True)
