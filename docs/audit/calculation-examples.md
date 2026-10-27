# Calculation Examples & Math Proofs ([AUD-DLV-2], [AUD-TQ-9])

Independent verification and test vectors for core math algorithms in `src/lib/math.ts`.

## 1. Project Health Score (`computeProjectHealthScore`)
Bounded in integer range $[0, 100]$. Weighted combination of commit velocity, open issue ratio, release freshness, documentation completeness, and 90-day uptime:
- 100 score: 100% uptime, >50 commits/30d, 0 issues, >=3 published docs, recent release <=30d.
- Test vectors verified in `tests/unit/db6-math.test.ts` and `tests/unit/math.test.ts`.

## 2. Percentile Rank (`percentileRank`)
Monotone, bounded in $[0, 100]$:
- $R = \frac{\text{count}(x_i < x) + 0.5 \cdot \text{count}(x_i = x)}{N} \cdot 100$

## 3. Token Estimation (`estimateTokens`)
Formula: $\lceil \text{characters} / 4 \rceil$. Locale and whitespace independent.

## 4. Scalar Moving Average (`movingAverage`)
Box window average with boundary replication; length of output identical to input.
