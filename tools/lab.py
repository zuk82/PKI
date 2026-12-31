"""Build static mobile reader from local modules. Requires pandoc and bs4."""
from pathlib import Path
from bs4 import BeautifulSoup
from html import escape
import re,subprocess
doc=BeautifulSoup(subprocess.check_output(['pandoc','-f','gfm','-t','html5','--wrap=none','about.md']).decode(),'html.parser')
doc.h1.decompose()
for a in doc.select('a'):
    a['rel']='noopener noreferrer'
    a['target']='_blank'
for table in doc.select('table'):
    if table.colgroup: table.colgroup.decompose()
    headers=[th.get_text() for th in table.select('th')]
    for row in table.select('tbody tr'):
        for label,td in zip(headers,row.select('td'),strict=True): td['data-label']=label
    table.wrap(doc.new_tag('div',attrs={'class':'scroll'}))
out=[]
for node in doc.contents:
    if node.name=='h2':
        if len(out) and any('<details>' in x for x in out):out.append('</details>')
        out.append('<details><summary>'+escape(node.get_text())+'</summary>')
    elif node.name:out.append(str(node))
out.append('</details>')
js='\n'.join(Path('src/'+name+'.mjs').read_text() for name in ['policy','fixtures','agents'])
js=re.sub(r'^import .*?;\s*|^export ', '', js, flags=re.M)
parts = [Path(p).read_text() for p in ('src/forms.mjs','src/assessment.mjs','tests/rc2-data.mjs')]
extra = re.sub(r'^import .*?;\s*|^export ', '', '\n'.join(parts), flags=re.M)
js += '\nconst rc2=(()=>{ const now=NOW;\n'+extra+'\n return {assess,snapshot};})();'
assert '</script' not in js.lower()
Path('Lab-PKI-v3.html').write_text(Path('tools/lab.html').read_text().replace('@@CORE@@',js).replace('@@DOC@@','\n'.join(out)))
