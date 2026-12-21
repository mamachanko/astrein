"""Disposable round-trip demonstration. No final wire format is implied."""
from math import perm
from pathlib import Path
import random
import sys
import zlib
from sizing import simple

words = sorted(w for w in Path(sys.argv[1]).read_text().splitlines()
               if 'E' in w and set(w) <= set('ABCEHRS'))
n = len(words)
assert n == 795

def score(w):
    return 1 if len(w)==4 else 10 if len(set(w))==len(w)==7 else len(w)

def synthetic(k):
    # Find unique words worth 79 points, then one four-letter finisher.
    pool = list(words)
    random.Random(k).shuffle(pool)
    last = next(w for w in pool if score(w)==1)
    pool.remove(last)
    paths = {(0,0):[]}
    for w in pool:
        for (used,total),path in list(paths.items()):
            if used<k-1 and total+score(w)<=79:
                paths.setdefault((used+1,total+score(w)),path+[w])
        if (k-1,79) in paths:
            return paths[k-1,79]+[last]
    raise ValueError(k)

def digits(number,width):
    result = ''
    for _ in range(width):
        number,index = divmod(number,255)
        result = chr(0x2801+index)+result
    assert number==0
    return result

def number(text):
    value = 0
    for ch in text:
        digit = ord(ch)-0x2801
        assert 0<=digit<255
        value = value*255+digit
    return value

def check(body):
    return digits(zlib.crc32(('example-date|'+body).encode()) % 255**2, 2)

def encode(result,edition):
    pool = list(words)
    rank = 0
    for w in result:
        rank = rank*len(pool)+pool.index(w)
        pool.remove(w)
    k = len(result)
    rank += sum(perm(n,j) for j in range(k))
    cells = max(21,7*((simple(n)[k]+4+6)//7))
    body = digits(edition,2)+digits(rank,cells-4)
    return body+check(body)

def decode(text):
    assert check(text[:-2])==text[-2:]
    edition = number(text[:2])
    rank = number(text[2:-2])
    k = 0
    while k<=80 and rank>=perm(n,k):
        rank -= perm(n,k)
        k += 1
    assert 1<=k<=80
    indices = []
    for i in reversed(range(k)):
        rank,pos = divmod(rank,n-i)
        indices.append(pos)
    assert rank==0
    pool = list(words)
    return edition,[pool.pop(i) for i in reversed(indices)]

for length in (12,16,20,80):
    result = synthetic(length)
    text = encode(result,42)
    assert decode(text)==(42,result)
    assert sum(map(score,result[:-1]))==79 and score(result[-1])==1
    assert encode(result[:-1][::-1]+result[-1:],42)!=text
    print(length,'answers,',simple(n)[length]+4,'cells budgeted,',len(text),'padded, round trip OK')
    for start in range(0,len(text),7):
        print(text[start:start+7])
