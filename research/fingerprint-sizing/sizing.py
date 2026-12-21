"""Fingerprint capacity experiment. Python 3.9+, no dependencies.

Run with a normalized corpus (one distinct uppercase A-Z word per line).
Writes per-puzzle measurements to stdout as CSV. Redirect to a disposable file.
Columns simpleK and validK are payload cells for all sequences through K, or
only completed rounds through K. Add edition and error check cells separately.
"""
import csv
import hashlib
import itertools
from collections import Counter, defaultdict
from functools import lru_cache
from math import comb, factorial
from pathlib import Path
import sys

GOAL = 80
BASE = 255
FACT = [factorial(i) for i in range(GOAL + 1)]


def puzzles(path):
    data = Path(path).read_bytes()
    words = data.decode('ascii').splitlines()
    print(len(words), 'words, SHA-256', hashlib.sha256(data).hexdigest(), file=sys.stderr)
    assert words == sorted(set(words))
    buckets = defaultdict(Counter)
    boards = set()
    for word in words:
        keys = ''.join(sorted(set(word)))
        assert word.isalpha() and word.isupper() and len(word) >= 4 and len(keys) <= 7
        isogram = len(keys) == len(word) == 7
        if isogram:
            boards.add(keys)
        points = 10 if isogram else 1 if len(word) == 4 else len(word)
        buckets[keys][points] += 1
    print(len(boards), 'letter sets,', 7*len(boards), 'centers before filtering', file=sys.stderr)
    for board in sorted(boards):
        by_center = {c: Counter() for c in board}
        for size in range(1,8):
            for subset in itertools.combinations(board, size):
                group = buckets.get(''.join(subset))
                if group:
                    for c in subset:
                        by_center[c].update(group)
        for center, hist in by_center.items():
            if sum(p*m for p,m in hist.items()) >= GOAL:
                yield board, center, hist


def finish_counts(hist):
    """Count complete ordered rounds by length, using positive integer scores.

    Let U[k] count ordered k-word lists worth <80. Every unfinished prefix
    of length k-1 has n-k+1 continuations. Remove those still unfinished.
    To compute U, group distinct words by score. First count subsets of
    non-unit words by length and total score. Each integer packs 80 counters
    in disjoint bit fields, with cumulative counts up to each score 0..79.
    Adding a word worth p shifts that array by p fields. Treat unit words
    separately so the packed arrays need at most 15 non-unit words.
    """
    n = sum(hist.values())
    ones = hist.get(1,0)
    limit = (GOAL-1)//5
    width = comb(n, min(n//2, limit)).bit_length()
    field = (1 << width)-1
    mask = (1 << (width*GOAL))-1
    subsets = [mask//field] + [0]*limit
    max_used = 0
    for p,m in sorted(hist.items(),reverse=True):
        if p == 1:
            continue
        assert p >= 5
        for used in range(max_used,-1,-1):
            old = subsets[used]
            for take in range(1, min(m,limit-used,(GOAL-1)//p)+1):
                addition = (old << (width*p*take)) & mask
                if not addition:
                    break
                subsets[used+take] += addition * comb(m,take)
        max_used = min(limit, max_used+m)
    unfinished = [0]*(GOAL+1)
    for unit in range(min(ones,GOAL-1)+1):
        ways = comb(ones,unit)
        shift = width*(GOAL-1-unit)
        for used in range((GOAL-1-unit)//5+1):
            unfinished[unit+used] += ways*((subsets[used] >> shift) & field)
    for k in range(GOAL):
        unfinished[k] *= FACT[k]
    return [0]+[unfinished[k-1]*(n-k+1)-unfinished[k] for k in range(1,GOAL+1)]


def payloads(counts):
    states, capacity, cells = 0, 1, 0
    for count in counts:
        states += count
        while capacity < states:
            cells += 1
            capacity *= BASE
        yield cells


@lru_cache(None)
def simple(n):
    term = 1
    counts = [1]
    for k in range(1,GOAL+1):
        term *= max(0,n-k+1)
        counts.append(term)
    return list(payloads(counts))


def extremes(hist, reverse):
    score = size = 0
    for p,m in sorted(hist.items(),reverse=reverse):
        take = min(m, (GOAL-score+p-1)//p)
        score += p*take
        size += take
        if score >= GOAL:
            return size
    raise ValueError('ineligible')


def measure(path):
    writer = csv.writer(sys.stdout,lineterminator='\n')
    writer.writerow(['letters','center','n','shortest','longest']+
                    [f'{kind}{k}' for kind in ('simple','valid') for k in range(1,GOAL+1)])
    for board, center, hist in puzzles(path):
        n = sum(hist.values())
        lo, hi = extremes(hist,True), extremes(hist,False)
        counts = finish_counts(hist)
        assert all((v>0 if lo<=k<=hi else v==0) for k,v in enumerate(counts))
        a = simple(n)
        b = list(payloads(counts))
        assert all(x>=y for x,y in zip(a,b))
        writer.writerow([board,center,n,lo,hi]+a[1:]+b[1:])


if __name__ == '__main__':
    measure(sys.argv[1])
