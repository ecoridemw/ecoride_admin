"""Move board items: python3 board.py <Status> KEY [KEY...]"""
import json,subprocess,sys
f=json.loads(subprocess.check_output(['gh','project','field-list','1','--owner','ecoridemw','--format','json']))
st=[x for x in f['fields'] if x['name']=='Status'][0]
opt={o['name']:o['id'] for o in st['options']}
items=json.load(open(__file__.rsplit('/',1)[0]+'/state.json'))['items']
for k in sys.argv[2:]:
    subprocess.check_call(['gh','project','item-edit','--id',items[k]['item_id'],'--project-id','PVT_kwDOE8qLY84BrSWZ','--field-id',st['id'],'--single-select-option-id',opt[sys.argv[1]]])
    print(k,sys.argv[1])
