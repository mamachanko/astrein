"""Cross-check packed counts against a plain DP and tiny exhaustive searches."""
from collections import Counter
import itertools
from math import factorial, perm
import random
from sizing import GOAL, finish_counts, simple


def reference(values):
    rows = [Counter() for _ in range(GOAL)]
    rows[0][0] = 1
    for i, score in enumerate(values):
        for j in range(min(i,GOAL-2),-1,-1):
            for subtotal,count in rows[j].items():
                if subtotal + score < GOAL:
                    rows[j+1][subtotal+score] += count
    u = [factorial(i)*sum(row.values()) for i,row in enumerate(rows)] + [0]
    return [0]+[u[i]*(len(values)-i)-u[i+1] for i in range(GOAL)]


def exhaustive(values):
    totals = [0]*(GOAL+1)
    for k in range(1,len(values)+1):
        for seq in itertools.permutations(values,k):
            if sum(seq[:-1]) < GOAL <= sum(seq):
                totals[k] += 1
    return totals


rng = random.Random(21)
scores = [1,1,1,5,6,7,8,9,10,10,11,12,17,20,25]
for n in range(1,9):
    for _ in range(5):
        sample = rng.choices(scores,k=n)
        assert exhaustive(sample) == finish_counts(Counter(sample))
for n in [10,20,40,80,120,240,480,1000]:
    sample = rng.choices(scores,k=n)
    assert reference(sample) == finish_counts(Counter(sample))
for n in (80, 110, 1500):
    assert finish_counts({1:n}) == [0]*80+[perm(n,80)]
for k,d,n in ((15,18,779),(15,19,1124),(15,20,1623),(20,18,156),(20,19,202),(20,20,264)):
    assert simple(n)[k] == d < simple(n+1)[k]
print('40 exhaustive cases, 8 independent subset counts, 3 all-unit cases and 6 capacity boundaries passed.')
