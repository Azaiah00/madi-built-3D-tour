"""Sync the dev build (/home/claude/madi) into this deploy repo.
   - source/app.mjs: dev app.mjs with the deploy patches (binary .glb fetch, progress bar)
   - public/js/plan.js, public/assets: copied from dev
   - public/index.html: dev page with share-preview head, progress bar, noscript
   Run: python3 sync.py  (then: npm run build)"""
import re, shutil, pathlib, base64, os
DEV='/home/claude/madi/'
s=open(DEV+'app.mjs').read()
a="""async function loadGLB(name){total++;const r=await fetch('assets/models/'+name+'.txt');if(!r.ok)throw new Error(name+' '+r.status);const b64=(await r.text()).trim();
  const bin=atob(b64),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const g=await gl.parseAsync(u8.buffer,'');tick();return g;}"""
assert a in s
s=s.replace(a,"""async function loadGLB(name){total++;const r=await fetch('assets/models/'+name+'.glb');if(!r.ok)throw new Error(name+' '+r.status);
  const g=await gl.parseAsync(await r.arrayBuffer(),'');tick();return g;}""")
a="function tick(){loaded++;setLoad(`Loading the home… ${Math.round(loaded/total*100)}%`);}"
assert a in s
s=s.replace(a,"function tick(){loaded++;const pc=Math.round(loaded/total*100);setLoad(`Loading the home… ${pc}%`);const b=$('loadFill');if(b)b.style.width=pc+'%';}")
a="setLoad('');$('goTour').disabled=false;"
assert a in s
s=s.replace(a,"setLoad('');{const t=$('loadTrack');if(t)t.style.display='none';}$('goTour').disabled=false;")
open('source/app.mjs','w').write(s)
shutil.copy(DEV+'src/plan.js','public/js/plan.js')
# assets: textures, skies, light volumes; models from the .txt base64 → .glb
os.makedirs('public/assets/models',exist_ok=True)
for f in pathlib.Path(DEV+'assets/tex').glob('*.jpg'):
    shutil.copy(f,'public/assets/tex/'+f.name)
for f in pathlib.Path(DEV+'assets').glob('*.jpg'):
    shutil.copy(f,'public/assets/'+f.name)
for f in pathlib.Path(DEV+'assets').glob('*.png'):
    shutil.copy(f,'public/assets/'+f.name)
for f in pathlib.Path(DEV+'assets/models').glob('*.txt'):
    open('public/assets/models/'+f.stem+'.glb','wb').write(base64.b64decode(f.read_text()))
# page
h=open(DEV+'index.html').read()
i=h.index('<script>\nwindow.PLAN=')
top=h[:i]
URL='https://madibuilt-3d-tour.netlify.app'
desc='Walk the Madi Built Plan Spotlight home in 3D: two stories, 3 bedrooms, 2.5 baths and a 2-car garage, day or night, right on your phone.'
old_head='<title>Madi Built Plan Spotlight — Walkable 3D Tour (Concept)</title>\n<link rel="icon" href="data:,">'
assert old_head in top
head=f'''<title>Madi Built Plan Spotlight — Walkable 3D Tour (Concept)</title>
<meta name="description" content="{desc}">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#14110f">
<link rel="icon" type="image/svg+xml" href="favicon.svg">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Madi Built Plan Spotlight">
<meta property="og:title" content="Walk the Plan Spotlight home in 3D">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{URL}/">
<meta property="og:image" content="{URL}/og-cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Plan Spotlight two-story farmhouse with white brick, board-and-batten and a covered front porch">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="Walk the Plan Spotlight home in 3D">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{URL}/og-cover.jpg">
<link rel="modulepreload" href="js/tour.js">'''
top=top.replace(old_head,head)
a='<div id="load">Loading the home…</div>'
assert a in top
top=top.replace(a,'<div id="loadTrack" aria-hidden="true"><div id="loadFill"></div></div>\n  <div id="load" role="status" aria-live="polite">Loading the home…</div>')
css='''  #loadTrack{width:min(260px,70%);height:3px;margin:14px auto 0;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}
  #loadFill{width:4%;height:100%;border-radius:3px;background:#e2632a;transition:width .35s ease}
</style>'''
k=top.rindex('</style>');top=top[:k]+css+top[k+len('</style>'):]
plan=open(DEV+'src/plan.js').read()
tail='''<noscript><div style="position:fixed;inset:0;display:grid;place-items:center;background:#14110f;color:#eee;font:16px system-ui;padding:24px;text-align:center">This 3D tour needs JavaScript turned on.</div></noscript>
<script src="js/plan.js"></script>
<script>
window.addEventListener("error",e=>{const l=document.getElementById("load");if(l)l.textContent="Sorry, this tour could not load on this device ("+(e.message||"error")+")."});
window.addEventListener("unhandledrejection",e=>{const l=document.getElementById("load");if(l)l.textContent="Sorry, this tour could not load ("+((e.reason&&e.reason.message)||"error")+").";console.error(e.reason)});
if(!window.WebGLRenderingContext){document.getElementById("load").textContent="This device's browser does not support 3D. Try Chrome or Safari.";}
</script>
<script type="module" src="js/tour.js"></script>
</body>
</html>
'''
page=top+tail
# preview card + canonical address (keep these when re-syncing)
page=page.replace(URL+'/og-cover.jpg',URL+'/og-card.jpg')
page=page.replace('<meta property="og:image:width" content="1200">','<meta property="og:image:secure_url" content="'+URL+'/og-card.jpg">\n<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">')
page=page.replace('content="The Plan Spotlight two-story farmhouse with white brick, board-and-batten and a covered front porch"','content="The Plan Spotlight farmhouse in autumn with the words Walk this home in 3D and a Tap to walk through button"')
extra='''
<!-- The one official address for this tour. Apps that make link previews use it. -->
<link rel="canonical" href="https://madibuilt-3d-tour.netlify.app/">
<script>
  // Netlify also gives every deploy its own long address, like
  // "6745ab12--madibuilt-3d-tour.netlify.app". If someone opens one of
  // those, send them to the main address so everyone sees the live tour.
  // Localhost is left alone, so "npm run dev" still works.
  if (location.hostname.endsWith('--madibuilt-3d-tour.netlify.app')) {
    location.replace('https://madibuilt-3d-tour.netlify.app/' + location.search + location.hash);
  }
</script>'''
k=page.index('<meta name="twitter:image"'); k=page.index('\n',k)
page=page[:k]+extra+page[k:]
assert page.count('og-card.jpg')==3
open('public/index.html','w').write(page)
print('synced')
