import re,pathlib,decimal
p=pathlib.Path('D07-PROD')
b=(p/'D07-PROD-BUDGET.md').read_text()
t=(p/'D07-PROD-TEST-MATRIX.md').read_text()
cases=re.findall(r'^\| ([ASPO]\d\d) ·',t,re.M)
assert len(cases)==len(set(cases))==42
print('cases',len(cases))
assert len(set(re.findall(r"^\| (V\d\d) ·",t,re.M)))==10
for i,(n,c,j,g) in enumerate([(28,0,1,5),(32,4,3,8),(56,16,56,12)]):
 m=n+c
 q,w=(128*n+32,64*n+16) if i==2 else (4*n+10*(g+1)+8*j+32,2*n+4*(g+1)+2*j+16)
 d=decimal.Decimal('0.128')*(j*120+2*(m-j))
 rr=[[m,m],[g,1],[q],[4*q,2*w],[m*256,m*128],[d],[8192*m]]
 for section,values in zip(['Anggaran per hari','Jumlah H1'],[[[n,c]]+rr,[[x*7 for x in row] for row in rr]]):
  lines=[l for l in b.split('### '+section)[1].split('\n\n')[1].splitlines() if l.startswith('|')][2:]
  actual=[[decimal.Decimal(f.strip().replace('.','').replace(',','.')) for f in l.split('|')[i+2].split('/')] for l in lines]
  assert actual==values,(actual,values)
 print('ok',i+1,q,w,d)
 # Reservasi tambahan di atas M kontrol dan Cron
 e=m+4
 rows=[l for l in b.split('Profil termasuk E |')[1].split('\n\n')[0].splitlines() if l.startswith('| ') ]
 for k in (1,7):
  line=rows[i+(3 if k==7 else 0)]
  actual=[decimal.Decimal(x.strip().replace('.','').replace(',','.')) for x in line.split('|')[2:-1] for x in x.split('/')]
  values=[e,e*256,e*128,d+decimal.Decimal('1.024'),8192*e,m*[2,5,8][i]+32,m*[50,100,250][i]+1000]
  assert actual==[k*x for x in values],(line,values)
 print('with reserve' , e,e*256,e*128,d+decimal.Decimal('1.024'),8192*e)
 assert 3*q*4+e*256<=105856 and 2*w+e*128<=16928
 assert e<=76 and e*8192<=766976
 assert e*120*decimal.Decimal('0.128')<=decimal.Decimal('1167.36')

# Model konseptual. Masing-masing perintah sah memakai satu RPC.
def scenario(platform=True,lost=True):
 ordinary=16
 reserved=dict(stop=2,status=1,recover=1)
 cut=False
 seq=0
 def route(action):
  nonlocal ordinary,cut,seq
  if not platform:return 'UNKNOWN'
  if action=='normal':
   if not ordinary or cut:return 'DENY'
   ordinary-=1
   return 'OK'
  if not reserved[action]:return 'ALTERNATE'
  reserved[action]-=1
  if action=='stop' and not cut:
   cut=True
   seq+=1
   if lost:return 'UNKNOWN'
  return 'CUT_CONFIRMED' if cut else 'UNKNOWN'
 if not platform:
  assert route('stop')==route('status')=='UNKNOWN' and not cut
  return
 for i in range(16):assert route('normal')=='OK'
 assert route('normal')=='DENY' and sum(reserved.values())==4
 assert route('stop')==('UNKNOWN' if lost else 'CUT_CONFIRMED')
 assert cut and route('stop')=='CUT_CONFIRMED' and seq==1
 assert route('stop')=='ALTERNATE'
 assert route('status')==route('recover')=='CUT_CONFIRMED'
 assert cut and seq==1 and not sum(reserved.values())
for args in [(True,True),(True,False),(False,True)]:scenario(*args)
print('STOP checks OK, D1 calls 0')

# Validate the new platform charges independently of the JS implementation.
rows=b.split('## FIX-05 dan FIX-06')[1].split('## FIX-004')[0].split('|---|')[-1].split('\n\n')[0].splitlines()[1:]
assert len(rows)==4
for line,(a,denied) in zip(rows,[(0,0),(1,0),(0,1),(1,1)]):
 worker=76+a+denied
 rpc=76+denied
 assert list(map(int,line.split('|')[1:-1]))==[
  a,denied,worker,rpc,256*rpc,128*rpc,worker*8,rpc*250,8192*worker,rpc*120*128]
 assert 7200+rpc*128<=17056 and 86400+rpc*256<=106112
 assert max(276,worker+rpc)==276 and max(766976,worker*8192)==766976
print('rejections OK, combined writes up to',7200+rpc*128)
ids=re.findall(r'^\| ([ASPOV]\d\d) ·',t,re.M)
evaluated=re.findall(r'^\| ([ASPOV]\d\d) \| (PASS|FAIL|PARTIAL|NOT_VERIFIED|NOT_EXECUTED) \|',t,re.M)
assert len(ids)==len(set(ids))==len(evaluated)==52 and sorted(ids)==sorted(k for k,v in evaluated)
from collections import Counter
print('LOCAL_ONLY',len(ids),Counter(v for k,v in evaluated))

# FIX-004. Historical sections above remain reproducible at their old assumptions.
import json,subprocess
active=b.split('## FIX-004 · RA03')[1].split('| RPC | Baca DO |')[1].split('\n\n')[0].splitlines()[2:]
assert len(active)==4
for line,(rpc,q,w) in zip(active,[(32,212,98),(40,274,122),(76,7200,3600),(77,7200,3600)]):
 reads,writes=rpc*768,rpc*256
 assert list(map(int,line.split('|')[1:-1]))==[rpc,reads,writes,12*q+reads,2*w+writes]
js="import {stress} from './D07/capacity.mjs';console.log(JSON.stringify([stress(0,0),stress(1,1)]))"
for cost in json.loads(subprocess.check_output(['node','--input-type=module','-e',js])):
 rpc=cost['rpc']
 assert cost['reads']==rpc*768 and cost['writes']==rpc*256
 assert cost['combinedRead']==86400+rpc*768 and cost['combinedWrite']==7200+rpc*256
 print('FIX-004',rpc,'remaining combined',4000000-cost['combinedRead'],80000-cost['combinedWrite'])
