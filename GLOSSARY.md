# Astrein

Everyone playing the same **daily puzzle** can compare results, even if they play at different times.

## Language

**Daily puzzle**  
The board drawn for a **puzzle date** from the eligible puzzles in a device’s last complete download. Devices with different pools can draw different boards. Each of its seven distinct letters from A–Z can be used as often as needed.

**Puzzle date**\
The Berlin calendar date of a **daily puzzle**. The next puzzle becomes available worldwide at midnight in Berlin. Players who keep playing past midnight can finish their **round** with its original **puzzle date**.

**Eligible puzzle**\
A set of seven distinct **letters** paired with a **center letter** that qualifies for the [daily draw](docs/daily-draw.md). The same seven letters can qualify with one center and fail with another.

**Center letter**\
The one letter of a **daily puzzle** that every **solution word** must contain at least once.

**Letter**\
One of the A–Z characters a player can tap in a **daily puzzle**. Each tap adds one letter.

**Round**\
One player's attempt to reach 80 points in as few **answers** as possible on a **daily puzzle**. Each **answer** is permanent, and the first one that brings the **score** to 80 or more completes the round.

**Corpus**  
All the German words and word forms Astrein recognizes, spelled exactly as players enter them. The corpus uses AE, OE, UE and SS for Ä, Ö, Ü and ß, as in ANHOEREN and GRUESSE.

**Solution word**\
Any word in the **corpus** that uses only letters from the **daily puzzle**, includes the **center letter** and is at least four letters long. A puzzle’s **solution words** include every such word, even if nobody plays it.

**Common word**\
A word in the **corpus** that Astrein treats as familiar enough to count toward puzzle eligibility. Less frequent **solution words** still earn their full points during a **round**.

**Very common short word**\
A **common word** of four or five **letters** that meets a higher frequency threshold. It counts toward puzzle eligibility whenever it is a **solution word**, regardless of when anyone finds it.

**Answer**\
A **solution word** the game has accepted from a player in a **round**.

**Answer list**\
One player’s **answers** in the order the game accepted them during a **round**. The third answer is the third word accepted, regardless of how long the player took.

**Duplicate**\
A word submitted with the same spelling as one already on the player’s **answer list**. A duplicate leaves the **score**, word count and **answer list** unchanged.

**Isogram**\
A **solution word** that uses each of the seven letters of a **daily puzzle** exactly once. HAMSTER is an isogram, but HAMSTERT repeats T.

**Score**\
The sum of the points earned in a **round**, including any points above 80. Each four-letter **answer** earns 1 point, each **isogram** earns 10 points in total, and every other **answer** earns 1 point per letter.

**Minimum word count**\
The fewest distinct **solution words** that can reach at least 80 points on the **round**’s original board. Every word available to that round counts, including uncommon words. A later **corpus** update can change what another player can achieve.

**Optimal solution**\
One example that reaches the **minimum word count** with the highest full **score**, then the most **isograms**. Take words in descending order of points, preferring isograms at equal points, then spelling from A–Z. Stop at the first total of 80 or more. The example stays separate from the player’s **answer list** and earns no place in the family standings.

**Perfect round**\
A **round** that matches its **optimal solution** in word count, full **score** and number of **isograms**. The player can find different words in any order.

**Result**  
The full **score** and complete **answer list** from a finished **round**. A result keeps its **puzzle date**, letters, **center letter** and any recorded **round details**. New results also keep one **optimal solution** and every **isogram** from that round, separate from the player’s answers. Older results leave whatever they lack unknown.

**Round details**\
The visible playing time in whole minutes and the order of accepted **answers**, shuffles, **duplicates** and rejected words. A [Spielzettel](docs/spielzettel.md#recorded-round-details) may carry totals when the sequence is too long. Missing details stay unknown.

**Spielzettel**\
A PNG showing the **puzzle date**, **score**, word count and **isogram** count. Its QR links to a read-only **result**. The [link itself](docs/spielzettel.md) carries the board, ordered **answers** and recorded details, so the reader can recover the round offline.

**Version**\
One rollout of the whole site, even if it only adds a word. Versions count upward. A restore brings an earlier one back.

## Family standings

Compare results for the same Berlin **puzzle date**, seven letters sorted A–Z and **center letter**. Shuffling or changing the **corpus** leaves the comparison unchanged. A different center means a different puzzle, even with the same seven letters.

Count the same player's ordered **answer list** for that puzzle once. A later share can supply more details without adding a win. Identical answers from different players count separately.

**Roswitha**\
Astrein’s mascot. She cheers players on during a **round** and uses shared **results** to keep track of the family standings.

**Champion**\
A player who ranks first on a **daily puzzle** by fewest **answers**, then highest **score**, then most **isograms**. If several players share first place, each earns a full win.

**Trophy**\
A playful distinction for a memorable find, a pattern in the players’ **answer lists** or a feat such as landing on exactly 80 points. Trophies have no effect on the standings.
