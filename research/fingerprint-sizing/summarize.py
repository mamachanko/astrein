"""Summarize sizing.py CSV. Each eligible board and center has equal weight."""
import csv
from collections import Counter
import sys
from sizing import simple


def quantiles(xs):
    a = sorted(xs)
    if not a:
        return '-'
    return '/'.join(str(a[max(0,(len(a)*p-1)//100)]) for p in (0,50,90,95,99,100))


def fit(a,avail):
    count = sum(x <= avail for x in a)
    return f'{count} ({100*count/len(a):.3f}%)' if a else '-'


with open(sys.argv[1]) as fp:
    rows = csv.reader(fp)
    next(rows)
    data = []
    ns, boards = [], []
    for r in rows:
        boards.append(''.join(r[:2]))
        ns.append(int(r[2]))
        data.append(bytes(map(int,r[3:])))
assert len(boards)==len(set(boards))
print(len(data), 'boards. Percentiles are min/median/p90/p95/p99/max, nearest rank.')
print('Solution words',quantiles(ns))
print('Shortest',quantiles(d[0] for d in data),Counter(d[0] for d in data))
print('Longest',quantiles(d[1] for d in data),Counter(d[1] for d in data)[80],'at 80')
for label,offset in [('simple',1),('valid',81)]:
    print(label,'assuming 2 edition and 2 check cells')
    print('K, feasible puzzles, total cells, fit 20, 21, 24, 28, 30, 32, 35, 42')
    for k in [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,25,30,40,60,80,0]:
        a=[d[offset+(k or d[1])]+4 for d in data if not k or d[0]<=k<=d[1]]
        print(k or 'all',len(a),quantiles(a),*(fit(a,w) for w in [20,21,24,28,30,32,35,42]))
    for w in [20,21]:
        limits = [next((k-1 for k in range(1,d[1]+1) if d[offset+k]+4>w),d[1]) for d in data]
        print('Capacity',w,quantiles(limits),'no finish',sum(limit<d[0] for limit,d in zip(limits,data)))
        print('First overflows', Counter(max(limit+1,d[0]) for limit,d in zip(limits,data) if limit<d[1]).most_common(10))
    print('Available payload, puzzle coverage at feasible 15,16,20,all')
    for w in range(14,22):
        print(w,*(fit([d[offset+(k or d[1])] for d in data if not k or d[0]<=k<=d[1]],w) for k in (15,16,20,0)))
    for k in [4,15,16,20]:
        a = [d[offset+k]+4 for d in data if d[0]<=k<=d[1]]
        print('Extra cells for 7x3', k, quantiles(max(0,x-21) for x in a))
for k in [4,10,12,15,16,20,25]:
    thresholds = []
    for w in range(15,20):
        lo,hi = k,2*k
        while simple(hi)[k] <= w:
            hi *= 2
        while hi>lo+1:
            mid = (lo+hi)//2
            if simple(mid)[k] <= w:
                lo = mid
            else:
                hi = mid
        thresholds.append(lo)
    print('Max N simple',k,*thresholds)
