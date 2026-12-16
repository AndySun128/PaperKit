"""Local PaperKit client, Python 3.10+. See SKILL.md."""
import os,sys,json,urllib.request,urllib.error,time,argparse,base64,re
from pathlib import Path

def call(path,data=None,raw=False):
    port=int(os.environ.get('PAPERKIT_PORT','8765'))
    token=os.getenv('PAPERKIT_TOKEN')
    if not token:
        p=Path(os.getenv('PAPERKIT_DATA',Path(__file__).resolve().parents[2]/'data'))/'agent.token'
        if not p.exists():raise SystemExit('Set PAPERKIT_DATA to the running PaperKit data directory.')
        token=p.read_text().strip()
    req=urllib.request.Request(f'http://127.0.0.1:{port}/api/'+path,json.dumps(data).encode() if data is not None else None,{'Authorization':'Bearer '+token,'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=90) as r:return r.read() if raw else json.load(r)
    except urllib.error.HTTPError as e:raise SystemExit(f'HTTP {e.code}: '+e.read().decode())
    except urllib.error.URLError:raise SystemExit('Start PaperKit and check PAPERKIT_PORT.')

def main():
    p=argparse.ArgumentParser()
    sub=p.add_subparsers(dest='cmd',required=True)
    for name in ('library','demo'):sub.add_parser(name)
    imp=sub.add_parser('import')
    imp.add_argument('file',type=Path)
    imp.add_argument('--ai',action='store_true')
    imp.add_argument('--subject',default='')
    imp.add_argument('--word-layout',action='store_true')
    o=sub.add_parser('ocr')
    o.add_argument('images',type=Path,nargs='+')
    o.add_argument('--answers',action='store_true')
    o.add_argument('--analysis',action='store_true')
    o.add_argument('--format',default='')
    for cmd in ['get','status','pdf','tex','bundle']:
        q=sub.add_parser(cmd)
        q.add_argument('id')
        if cmd in ['pdf','tex']:q.add_argument('output',type=Path)
    a=p.parse_args()
    if hasattr(a,'id') and not re.fullmatch('[a-f0-9]{32}',a.id):p.error('invalid ID')
    if a.cmd=='library':return call('library')
    if a.cmd in ['ocr','demo','import']:
        if a.cmd=='import':
            d={'document':dict(name=a.file.name,data=base64.b64encode(a.file.read_bytes()).decode(),ai=a.ai,subject=a.subject,convert=a.word_layout)}
        else:d={'demo':True} if a.cmd=='demo' else dict(images=[base64.b64encode(i.read_bytes()).decode() for i in a.images],opts=dict(answer=a.answers,analysis=a.analysis,format=a.format))
        id=call('jobs',d)['id']
        print('ID '+id,file=sys.stderr)
        for _ in range(900):
            s=call('jobs/'+id)
            if s['state']=='done':return call('papers/'+id)
            if s['state']=='error':raise SystemExit(s['error'])
            time.sleep(2)
        raise SystemExit('Still running. Use status with the ID. Do not resubmit.')
    if a.cmd in ['get','status']:return call(('papers/' if a.cmd=='get' else 'jobs/')+a.id)
    data=call(a.cmd+'/'+a.id,raw=True)
    with a.output.open('xb') as f:f.write(data)
    return {'path':str(a.output.resolve())}
if __name__=='__main__':print(json.dumps(main(),ensure_ascii=False,indent=2))
