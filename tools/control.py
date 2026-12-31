"""One signed owner operation. No wallet or credentials in command arguments."""
import argparse
import getpass
import hashlib
import hmac
import http.client
import json
import re
import secrets
import time

def main():
    p = argparse.ArgumentParser(description='Kontrol privat Worker observasi PKI RC2')
    p.add_argument('host', help='hostname Worker milik sendiri tanpa https atau path')
    p.add_argument('action', choices=['status','STOP','OBSERVE','freeze','feedback'])
    p.add_argument('--epoch',type=int)
    p.add_argument('--campaign')
    p.add_argument('--phase')
    p.add_argument('--label',choices=['useful','irrelevant'])
    args = p.parse_args()
    if not re.fullmatch(r'[a-z0-9.-]+[.][a-z]{2,24}',args.host):
        p.error('Hostname tidak valid')
    cmd = {'action':args.action}
    if args.action != 'status':
        if not args.epoch:p.error('Gunakan --epoch dari status terkini')
        cmd['epoch']=args.epoch
    if args.action in ('freeze','feedback'):
        if not args.campaign or not args.phase:p.error('Gunakan --campaign dan --phase')
        cmd.update(campaign=args.campaign,phase=args.phase)
    if args.action=='feedback':
        if not args.label:p.error('Gunakan --label')
        cmd['label']=args.label
    body=json.dumps(cmd,separators=(',',':'))
    key=getpass.getpass('Kunci kontrol pemilik > ').encode()
    if len(key)<32:p.error('Kunci terlalu pendek')
    now=str(time.time_ns()//1000000)
    nonce=secrets.token_hex(16)
    msg='\n'.join(['/control',now,nonce,body]).encode()
    sig=hmac.new(key,msg,hashlib.sha256).hexdigest()
    conn=http.client.HTTPSConnection(args.host,timeout=12)
    try:
        conn.request('POST','/control',body,{'X-Time':now,'X-Nonce':nonce,
            'X-Signature':sig,'Content-Type':'application/json'})
        res=conn.getresponse()
        print(res.status,json.dumps(json.loads(res.read(65536)),indent=2))
    finally:
        conn.close()

if __name__ == '__main__':
    main()
