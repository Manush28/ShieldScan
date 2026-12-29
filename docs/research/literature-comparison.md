# ShieldScan 2.0 literature comparison

**28 December 2026 · Manush's detection workstream · Preliminary review**

Can grouping overlapping evidence reduce false warnings on genuine sign-ins while preserving timely phishing detection when forms appear after page load?

## Scope

This initial screening uses abstracts and publisher summaries. The final column contains proposed ShieldScan experiments. It does not describe omissions proven in the cited work. Full methods, datasets and related work still need review before claiming novelty.

## Five studies and their implications

| Study and source | What the authors studied | What ShieldScan should test |
| --- | --- | --- |
| [PhishLang](https://arxiv.org/abs/2408.05667) | Client-side detection using URL and website source context with lightweight language models. | Compare local rules with and without the optional model. Measure latency and false warnings at comparable recall. |
| [PhishIntention](https://www.usenix.org/conference/usenixsecurity22/presentation/liu-ruofan) | Visual brand cues and interactions to determine whether a page seeks credentials. | Compare identical sign-in flows before and after the user reveals a form. Keep ordinary logins in the benign set. |
| [DynaPhish](https://www.usenix.org/conference/usenixsecurity23/presentation/liu-ruofan) | Expanding brand knowledge and checking legitimacy through interaction when brand information is missing. | Report familiar and unfamiliar brands separately. Measure how often the detector returns UNKNOWN. |
| [PhishInPatterns](https://www.phanivadrevu.com/files/papers/phish_in_patterns.pdf) | User interactions and interface patterns on phishing websites, studied through automated browsing. | Build harmless single-step and multi-step test pages. Record the time between a form appearing and a warning. |
| [Hannousse and Yahiouche](https://arxiv.org/abs/2010.12847) | Reproducible, extensible phishing datasets for comparing feature sets and tracking changes over time. | Version the dataset, group related sites and campaigns, and evaluate each variant on the same held-out visits. |

## First experiment for Manush

In v1.0.0 a digit in a domain can contribute to the letter-number rule and the typo score. A login form can then trigger an additional combined penalty. A digit by itself does not establish brand impersonation.

1. Preserve the original scoring behavior as a reference. Use fixed offline inputs for all external checks.
2. Compare a second version that counts a digit pattern once and reserves the impersonation bonus for independent brand evidence. Keep the remaining inputs, weights and thresholds fixed. To isolate the effects, test each change alone and then both together.
3. Include benign and phishing-labelled examples with and without digits. Separate ordinary login forms from forms revealed later. Use synthetic examples for behavior checks and independently labelled visits for effectiveness claims.
4. Hold browser behavior fixed during the scoring comparison. In a separate comparison, switch on event-driven reassessment and measure the difference on identical visit sequences.

## Decide before the final test

Agree on the observation window, detection deadline, positive verdicts and maximum acceptable recall loss before examining the held-out results. Count each visit once per outcome.

- False-warning rate = benign visits warned or interrupted / all eligible benign visits.
- Wrong-interruption rate = benign visits interrupted / all eligible benign visits.
- Timely recall = phishing visits detected by the deadline / all eligible phishing visits. Keep unknowns and late decisions in the denominator.
- Coverage = visits with valid decisions / all eligible visits. Report unknowns, deadline misses and median and 95th-percentile delay separately.

Manush records detector verdicts. Vineet records actual browser actions. Namra compares paired visits and reports uncertainty by site. A reduction in warnings is inconclusive if coverage falls or recall loss exceeds the agreed limit.

**Open question.** How much does each change contribute? No result or claim of originality has been established.
