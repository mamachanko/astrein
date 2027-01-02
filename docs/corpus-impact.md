# What would players lose by trimming word forms?

**Current selection.** The [daily draw](daily-draw.md) uses the **Inclusive
trial** below with two later checks. All 9,121 eligible puzzles across
1,848 sets stayed in their original order. After community additions
and exclusions the download has 205,624 spellings.

Each row compares the vocabulary before and after that step. A score
loss counts only if the minimum word count stayed the same. An isogram
loss counts only if both word count and full score stayed the same.
Different examples of equally good finishes count as ties.

| Check | Reviewed spellings | Removed | Fit a puzzle | Puzzles losing an answer | More words needed | Lower score | Fewer isograms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Adjective families](../corpus/README.md#adjective-families) | 205,870 | 441 | 129 | 891 | 5 | 119 | 1 |
| [Noun families](../corpus/README.md#noun-families) | 205,784 | 86 | 37 | 712 | 4 | 33 | 0 |
| Both checks against the original 206,311 | 205,784 | 527 | 166 | 1,476 | 9 | 150 | 0 |

Neither step added a spelling. The noun check removed no isogram.
On 690 of the 712 affected puzzles, the ordinary plural also fits.
On the other 22, it lacks the required center letter. The two steps
overlap on 127 puzzles, so their effects need separate comparisons.
Keeping the three reviewed exceptions leaves every optimal word count,
full score and isogram count unchanged compared with removing all 89.

**Original comparison.** The figures below predate both checks. The baseline
is the untrimmed source union.

**If the aim is fewer finishes built from one word, prefer the inclusive
trim.** It keeps bare verbal participles playable. On 15,787 puzzles shared
with the untrimmed baseline, it cuts proven wins with one headword from
657 to 11. On 1,302 puzzles where every optimal finish needs at least three
forms of one headword, players could match the new optimum with at most two.

Players would lose 3,819 common spellings, and 3,526 of those
15,787 puzzles take more words to finish. If keeping familiar answers matters
more, keep the untrimmed corpus. **Excluding bare participles too** removes
another 882 common spellings for just three more clear gains in variety
on 14,286 shared puzzles.

**Requiring a supported isogram** costs 13,963 of 24,714 puzzles in the
untrimmed baseline and 6,666 of 15,787 after the inclusive trim. It changes
no answer or optimum on the puzzles that remain. The evidence measures
what players *can* do. It cannot tell us how people play or which answers
they find fair. The comparison itself draws no puzzles.

## What stays playable?

The baseline has 325,662 distinct spellings after German spelling conversion.
One qualifying reading saves the whole spelling, including ordinary plurals
and independent adjectives. Both trims keep accepted and provisional words
at full points. Only the stricter trim treats bare verbal participles as
exclusions. Other accepted or unresolved readings can still save them.

| Decision out of 325,662 | Inclusive | Stricter |
|---|---:|---:|
| Accepted | 144,821 (44.47%) | 144,821 (44.47%) |
| Provisional | 61,490 (18.88%) | 53,327 (16.37%) |
| Excluded | 119,351 (36.65%) | 127,514 (39.16%) |
| **Still playable** | **206,311** | **198,148** |

An accepted reading coexists with an excluded one for 135,480 inclusive
and 135,906 stricter spellings. These are already in the accepted row.

The dictionaries analyse 275,629 spellings, offer only inconclusive matches
for 950 and miss 49,083. Even an analysed form can leave the policy undecided.
Both trims keep the 49,083 gaps and 4,244 unresolved spellings provisionally.
The inclusive trim keeps **8,163 more** solely because of participles,
including 882 common words, one very common short word and 546 isograms.
Its provisional readings include 3,605 present and 4,715 past participles,
overlapping with unresolved evidence.

| Losses, counting each spelling once per row | Inclusive | Stricter |
|---|---:|---:|
| Common, out of 17,842 | 3,819 | 4,701 |
| Very common short, out of 1,188 | 181 | 182 |
| Isograms, out of 11,070 | 3,500 | 4,046 |
| Conjugated verb | 52,841 | 54,956 |
| Declined adjective | 39,081 | 39,088 |
| Oblique case | 34,382 | 34,393 |
| Declined participle | 0 | 1 |
| Bare present participle | 0 | 3,542 |
| Bare past participle | 0 | 4,621 |
| Explicit Roman numeral | 0 | 0 |

Rows overlap. Declined participles labelled as adjectives count there.
Discounting automatically generated noun and adjective readings can miss
genuine homographs. Rarity alone excludes nothing, but incomplete readings
can still hide an ordinary plural or a regional use. See the
[reading rules and limitations](../corpus/README.md#compare-vocabulary-under-both-trims).

## Which puzzles remain?

Each puzzle pairs a seven-letter set with one qualifying center. Only
solutions containing that center count. Keep the four-letter minimum,
80-point target, an isogram, 160 common points and five very common short
words. The **trial** also requires an isogram supported as an ordinary
nominative noun (singular or plural), infinitive or base adjective. It may
be rare. A name alone cannot qualify. Every playable isogram still scores ten.

Whole pools differ in composition. These means describe each pool's
optimal finishes, with one observation per puzzle.

| Pool | Sets | Puzzles | Mean words | Mean score | Mean isograms |
|---|---:|---:|---:|---:|---:|
| Baseline | 4,859 | 24,714 | 6.744 | 85.552 | 0.203 |
| Inclusive | 3,285 | 15,787 | 6.805 | 85.483 | 0.208 |
| Stricter | 2,995 | 14,286 | 6.797 | 85.549 | 0.199 |
| Baseline trial | 2,063 | 10,751 | 6.672 | 85.686 | 0.204 |
| Inclusive trial | 1,848 | 9,121 | 6.746 | 85.607 | 0.199 |
| Stricter trial | 1,827 | 8,945 | 6.748 | 85.663 | 0.190 |

No comparison gained puzzles. Each loss counts once, even if several
checks failed. All lost puzzles could still reach 80. In rows marked
“Trial” both sides already require support.

| Change | Retained | Lost | No isogram | Below 160 common points | Below five very common short words |
|---|---:|---:|---:|---:|---:|
| Baseline → inclusive | 15,787 | 8,927 | 5,812 | 4,238 | 440 |
| Baseline → stricter | 14,286 | 10,428 | 7,368 | 4,738 | 440 |
| Inclusive → stricter | 14,286 | 1,501 | 1,226 | 362 | 0 |
| Trial baseline → inclusive | 9,121 | 1,630 | 0 | 1,568 | 148 |
| Trial baseline → stricter | 8,945 | 1,806 | 0 | 1,753 | 148 |
| Trial inclusive → stricter | 8,945 | 176 | 0 | 176 | 0 |

Adding the trial alone drops 13,963 baseline, 6,666 inclusive and 5,341
stricter puzzles, all for lack of support. This explains why the extra
participle exclusion costs only 176 puzzles under the trial. A supported
isogram survives both trims.

## What changes on the same puzzles?

Only pairs eligible on both sides enter these comparisons. Rank finishes
by fewest words, then highest full score, then most isograms. Any exact tie
suffices. Each changed optimum worsens by this ranking. A longer finish
can score higher. The three measures overlap.

| Change | Shared | Any change | More words | Score changed | Isogram count changed |
|---|---:|---:|---:|---:|---:|
| Baseline → inclusive | 15,787 | 11,805 | 3,526 | 11,707 | 1,453 |
| Baseline → stricter | 14,286 | 10,618 | 3,273 | 10,505 | 1,243 |
| Inclusive → stricter | 14,286 | 858 | 195 | 832 | 71 |
| Trial baseline → inclusive | 9,121 | 6,574 | 1,928 | 6,530 | 654 |
| Trial baseline → stricter | 8,945 | 6,449 | 1,971 | 6,387 | 628 |
| Trial inclusive → stricter | 8,945 | 506 | 130 | 493 | 37 |

### When is a provisional answer unavoidable?

Remove only provisional words and score again. Count a puzzle if no equally
good finish remains. On the full baseline, run this separately from
removing only proposed exclusions, without rechecking eligibility.
Every puzzle still reached 80 in these tests.

| Starting pool | Classification | Puzzles | Worse without provisional | Worse without exclusions |
|---|---|---:|---:|---:|
| Baseline | Inclusive | 24,714 | 7,541 | 19,253 |
| Baseline | Stricter | 24,714 | 6,792 | 19,313 |
| Baseline trial | Inclusive | 10,751 | 3,012 | 7,846 |
| Baseline trial | Stricter | 10,751 | 2,796 | 7,875 |

### Can players match the optimum with different words?

A **single-headword win** reaches 80 in the minimum word count, even for
fewer points. A **varied optimum** matches all three criteria with at most
two answers per headword. These questions are independent. Masculine and
feminine headwords stay distinct. A link to a gender counterpart alone
leaves its headword open. Case-marked forms still belong to the headword
whose table lists them. “Proven” means the result holds despite gaps and
ambiguity in the available headword evidence.

Across all 24,714 baseline puzzles, 918 have a proven single-headword win
and 16,425 have a proven varied optimum. Among the 10,751 baseline trial
puzzles those counts are 457 and 7,346. The trial alone leaves every
retained puzzle's family outcomes and reliance on provisional words intact.

Counts below show before → after on the same puzzles. Baselines use the
destination's provisional labels. Between trims, bare participles leave
that category, so a fall in dependence need not mean better evidence.

| Change | Shared | Need provisional | Proven single-headword win | Proven varied optimum | Variety uncertain |
|---|---:|---:|---:|---:|---:|
| Baseline → inclusive | 15,787 | 4,535 → 7,549 | 657 → 11 | 10,684 → 11,607 | 3,373 → 4,152 |
| Baseline → stricter | 14,286 | 3,793 → 6,150 | 641 → 11 | 9,619 → 10,398 | 3,090 → 3,864 |
| Inclusive → stricter | 14,286 | 6,745 → 6,150 | 11 → 11 | 10,455 → 10,398 | 3,803 → 3,864 |
| Trial baseline → inclusive | 9,121 | 2,382 → 3,869 | 433 → 10 | 6,301 → 6,949 | 1,833 → 2,152 |
| Trial baseline → stricter | 8,945 | 2,133 → 3,406 | 432 → 10 | 6,185 → 6,785 | 1,797 → 2,144 |
| Trial inclusive → stricter | 8,945 | 3,768 → 3,406 | 10 → 10 | 6,821 → 6,785 | 2,104 → 2,144 |

The inclusive trim makes **more optima depend on provisional words**.
It also leaves 5,153 of 15,787 single-headword outcomes unresolved. Of
657 proven single-headword wins, 401 become impossible, 247 become
uncertain and nine remain proven. Two new ones appear.

Of 1,730 puzzles where variety was impossible, 1,302 become demonstrably
varied, 400 become uncertain and 28 remain impossible. The stricter step
converts just three of those 28 to proven variety. It resolves another
19 uncertain cases in favour of variety but makes 79 previously proven
cases uncertain. With the trial, the stricter step again yields three
clear gains and makes 51 proven cases uncertain.

All pools have ambiguous and missing headwords somewhere on every puzzle.
Even among answers that can feature in a tied optimum, 17,368 of 24,714
baseline puzzles have ambiguity and 11,549 have gaps. These overlap.
[How to reproduce the measurements](../corpus/README.md#reproduce-the-impact-report)
explains how the comparison handles uncertainty.
