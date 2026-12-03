# FitnessTrek Recipe Recommender Evaluation Report

- **Corpus:** 12-recipe macro-labeled evaluation benchmark corpus
- **Evaluated Queries:** 6 held-out remaining-budget profiles (`K=5`)

## Offline Evaluation Metrics

| Method                                                            | Precision@5 | Mean Macro Cosine@5 | Diet Tag Hit Rate@5 |
| ----------------------------------------------------------------- | ----------: | ------------------: | ------------------: |
| Content-Based Similarity (Macro Cosine + Diet Jaccard + Kcal Fit) |       0.733 |               0.959 |               0.833 |
| Random Uniform Baseline                                           |       0.467 |               0.930 |                   - |

## Production Fallback & Graceful Degradation

- `recommendRecipesForRemaining` runs deterministically in TypeScript (`packages/shared`) using local/cached catalog recipes when offline or when any remote service is unavailable.
