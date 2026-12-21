"""Generate test inputs in Python and treat the JavaScript decoder as a black box."""
import itertools
import json
import os
from math import perm
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
DATE = '2026-12-21'
MIDDLE = '2026-12-22'
LARGE = '2026-12-23'
SHARE = 'ASTREIN REITER STRASSE STERNE INSERAT STARTEN RENNEN TRENNEN TASTEN EINREISEN INTERESSE'.split()
KNOWN = '⠁⠫⠁⠁⠎⠑⠉\n⣣⡒⡍⢻⡲⡌⣚\n⠛⢹⣨⠳⠤⣮⠢'
runs = 0


def isogram(w):
    return len(w) == len(set(w)) == 7


def points(w):
    return 10 if isogram(w) else 1 if len(w) == 4 else len(w)


def finish(words, k):
    # Replace the cheapest word until crossing 80. The last replacement
    # always comes after a prefix worth at most 79.
    pool = sorted(words, key=points)
    play = pool[:k]
    while sum(map(points,play)) < 80:
        assert len(pool) > k
        play = play[1:] + [pool.pop()]
    assert len(set(play)) == k and sum(map(points,play[:-1])) < 80
    return play


def digits(value, width):
    out = ''
    for _ in range(width):
        value, x = divmod(value,255)
        out = chr(0x2801+x)+out
    assert value == 0
    return out


def encode(catalog, play, edition=42):
    n, k = len(catalog), len(play)
    rank = sum(perm(n,j) for j in range(k))
    # Lexicographic position via independent suffix counts.
    available = catalog.copy()
    for i,w in enumerate(play):
        rank += available.index(w) * perm(n-i-1,k-i-1)
        available.remove(w)
    states = sum(perm(n,j) for j in range(k+1))
    payload = 0
    while 255**payload < states:
        payload += 1
    width = max(21, ((payload+2+6)//7)*7)
    text = digits(edition,2)+digits(rank,width-2)
    return payload+2, '\n'.join(text[i:i+7] for i in range(0,width,7))


def invoke(*args, stdin='', error=None):
    global runs
    p = subprocess.run(['node',str(HERE/'decode.mjs'),*args],input=stdin,
                       text=True,capture_output=True,timeout=10)
    runs += 1
    out = json.loads(p.stdout)
    assert p.stdout == json.dumps(out,indent=2,ensure_ascii=False)+'\n'
    assert p.returncode == int(error is not None) and out.get('error') == error, (error,out)
    if error:
        assert 'answers' not in out
    return out


def explicit(date,text,error=None):
    return invoke('--date',date,'--fingerprint',text,error=error)


def verify(date, play, edition=42):
    budget, text = encode(catalogs[date],play,edition)
    answers = [dict(word=w,points=points(w),isogram=isogram(w)) for w in play]
    score = sum(map(points,play))
    count = sum(map(isogram,play))
    header = 'Astrein · '+'.'.join(reversed(date.split('-')))
    totals = f"{score} Punkte · {len(play)} Wörter · {count} Isogramm"+('e' if count!=1 else '')
    share = header+'\n'+totals+'\n\n'+text
    expected = dict(puzzleDate=date,edition=edition,letters=boards[date],center='E',
                    score=score,wordCount=len(play),isogramCount=count,answers=answers,warnings=[])
    assert explicit(date,text) == expected
    assert invoke(stdin=share) == expected
    return dict(cells=budget,rows=text.count('\n')+1,share=share,result=expected)


def synthetic(letters,n):
    # Deterministic stand-ins allow offline reproduction without redistributing the corpus.
    words = {letters}
    if letters == boards[DATE]:
        words.update(SHARE)
    for length,target in [(4,140),(20,4),(7,n)]:
        candidates = ('E'+''.join(s) for s in itertools.product(letters,repeat=length-1))
        for word in itertools.islice(candidates,target):
            if len(words) == n:
                break
            words.add(word)
    return sorted(words)


boards = {DATE:'AEINRST',MIDDLE:'ABCEHRS',LARGE:'EGINRST'}
sizes = {DATE:4818,MIDDLE:795,LARGE:5558}
trial = len(sys.argv)>1
if trial:
    words = Path(sys.argv[1]).read_text().splitlines()
    catalogs = {d:sorted(w for w in words if 'E' in w and set(w)<=set(b)) for d,b in boards.items()}
else:
    catalogs = {d:synthetic(b,sizes[d]) for d,b in boards.items()}
assert {d:len(v) for d,v in catalogs.items()} == sizes
with tempfile.TemporaryDirectory() as tmp:
    os.environ['FIXTURES'] = tmp
    root = Path(tmp)
    days = {}
    for d,words in catalogs.items():
        days[d] = dict(letters=boards[d],center='E',file=d+'.json')
        (root/(d+'.json')).write_text(json.dumps(words[::-1]))
    for edition in [0,42,65024,43]:
        (root/f'{edition}.json').write_text(json.dumps(
            dict(codec='future' if edition==43 else 'ordered-v1',days=days)))

    a = verify(DATE,SHARE)
    b = verify(DATE,[SHARE[1],SHARE[0]]+SHARE[2:])
    block = a['share'].split('\n\n')[1]
    if trial:
        assert block==KNOWN
    assert a['share']!=b['share']
    assert a['result']['score']==83 and a['result']['isogramCount']==2
    selected = {'original':a,'swapped':b}
    for k,target,rows in [(15,21,3),(16,22,4),(28,36,6),(80,98,14)]:
        example = verify(MIDDLE,finish(catalogs[MIDDLE],k))
        assert (example['cells'],example['rows']) == (target,rows)
        selected[str(k)] = example
    for k in range(4,81):
        example = verify(LARGE,finish(catalogs[LARGE],k))
        if k in (4,80):
            selected['large'+str(k)] = example
    assert (example['cells'],example['rows']) == (127,19)
    for edition in (0,65024):
        verify(DATE,SHARE,edition)

    flat = block.replace('\n','')
    for s in (flat,' \r\n\t'.join(flat),block.replace('\n','\r\n')):
        assert explicit(DATE,s)==a['result']
        assert invoke(stdin=DATE+'\n'+s)==a['result']
    wrong = a['share'].replace('83 Punkte · 11 Wörter · 2 Isogramme','85 Punkte · 10 Wörter · 1 Isogramm')
    warning = invoke(stdin=wrong)
    assert warning['warnings'] == [dict(field=f,displayed=v,calculated=c) for f,v,c in
        [('score',85,83),('wordCount',10,11),('isogramCount',1,2)]]
    assert warning['answers']==a['result']['answers']
    selected['mismatch'] = dict(share=wrong,result=warning)

    for bad in (flat[:-1],flat[:-7],flat[:2]+'⠁'*7+flat[2:],flat[:5]+'x'+flat[6:],
                '⠀'+flat[1:],flat+'\u200b','⣿'*19+flat,flat[:2]+'⣿'*19,flat[:2]+'⠁'*19):
        explicit(DATE,bad,'invalid_fingerprint')
    for bad in (a['share']+'\n'+b['share'],DATE+'\n'+flat+' more '+flat):
        invoke(stdin=bad,error='ambiguous_share')
    for bad in ('',flat,DATE):
        invoke(stdin=bad,error='incomplete_share')
    invoke('--date',DATE,error='invalid_arguments')
    explicit('2026-02-29',flat,'invalid_date')
    explicit('2026-12-24',flat,'puzzle_unavailable')
    assert explicit(DATE,digits(41,2)+flat[2:],'edition_unavailable')['edition']==41
    explicit(DATE,digits(43,2)+flat[2:],'unsupported_codec')
    for bad in (SHARE[:-1],SHARE+[next(w for w in catalogs[DATE] if w not in SHARE)]):
        assert bad[-1] in catalogs[DATE]
        explicit(DATE,encode(catalogs[DATE],bad)[1],'invalid_round')
    try:
        encode(catalogs[DATE],SHARE+[SHARE[0]])
    except ValueError:
        pass
    else:
        raise AssertionError('duplicate accepted')
    if trial:
        explicit(DATE,flat+'⠁'*7,'invalid_round')
        explicit(LARGE,flat,'invalid_round')
        other = invoke(stdin=a['share'].replace('21.12','22.12'))
        assert (other['score'],other['wordCount'],other['isogramCount']) == (85,14,0)
        assert len(other['warnings']) == 3
        assert explicit(MIDDLE,flat)['warnings']==[]
        changed = a['share'][:-1]+chr(ord(flat[-1])+34)
        changed_result = invoke(stdin=changed)
        assert changed_result['answers'][-1]['word']=='INTERNATE'
        assert changed_result['warnings']==[]
        print('Changed last cell:',flat[-1],changed[-1],'same totals, different last word')
    for name,item in selected.items():
        if name != 'mismatch':
            print(name,item['cells'],'budgeted cells',item['rows'],'rows',item['result']['score'],'points')
    print('Passed',runs,'decoder invocations including every length from 4 through 80')
    if trial:
        for example in selected.values():
            if example['result']['wordCount'] != 11:
                del example['result']['answers']
        (HERE/'trial-examples.json').write_text(json.dumps(selected,indent=2,ensure_ascii=False)+'\n')
