# NagarPulse · From Round 2 to a major project

The prototype answers a concrete question. When a department claims a complaint has been resolved, who can check the claim and challenge it?

## Working prototype

Residents can file a complaint, follow its service clock, inspect the work order and contest a proposed closure. The prototype includes a public scorecard, a restricted hosted profile, a runnable evaluation and a local walkthrough. The public demo uses fictional records and simulates both roles within one browser.

## Major project plan

| Milestone | Engineering work | Acceptance criteria |
|---|---|---|
| Week 1 · Ownership | Create separate resident, officer and supervisor accounts. Define access per endpoint and per case. | Role and ownership tests reject updates by an unrelated account. |
| Week 2 · Reliability | Move to PostgreSQL with migrations, separate event records, a durable scheduler and retryable notification jobs. | A restart during a breach produces one escalation for that service cycle. |
| Week 3 · Evidence | Use private object storage, limited access, retention rules, reasons for overrides and independent review for disputes. | Only authorised people can retrieve evidence. Repeated attempts and disputed cases remain auditable. |
| Week 4 · Language and access | Translate review and notice flows, test keyboard and screen-reader use, add low-bandwidth drafts and an alternative to mandatory site IDs. | Five participants can independently file, challenge and find a complaint on mobile. Record consent and failure cases. |
| Week 5 · ML baseline | Label English, Hindi and Hinglish complaint pairs. Hold out entire locations. Compare the exact-site rule with TF-IDF and a compact CPU embedding model. | Report precision, recall, false merges, memory use and latency separately for each language. Suggestions require human approval. |
| Week 6 · Audit study | Compare fixed thresholds with time-windowed delay rates. Display sample size, pending reviews, repeat breaches and appeal outcomes. | Trends are reproducible from exported records, with low-volume departments clearly marked. |
| Week 7 · Deployment | Add monitoring, backups, restore tests, data retention enforcement and a synthetic-data staging deployment. | A documented recovery exercise succeeds. Review permission and privacy risks before any real pilot. |
| Week 8 · Dissertation and portfolio | Publish an evaluation report, failure analysis, architecture decisions, API docs and a short technical walkthrough. | Another student can reproduce the measurements with the documented environment. |

## Evaluation questions

- Can an officer complete a complaint without the resident's approval?
- Does changing owners preserve time already spent?
- Are images, locations and free text excluded from every public export?
- How often does a duplicate suggestion incorrectly group two nearby problems?
- Does the review process help people spot an incorrect work order? Measure this in a consented study before claiming an outcome.

The local prototype answers the first three questions with synthetic software checks. The last two require new evaluation data.
