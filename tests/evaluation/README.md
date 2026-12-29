# Quality evaluation

Status: **not run**. Nobody has scored any draft or verdict with this kit. Until somebody has, report
both evaluations as not run, never as passed (PRD §6, NR-016).

The automated tests use made-up answers, so they say nothing about how good the drafts or verdicts of
a model are. This kit is for finding that out by hand, with a real model.

## Who runs it

The project owner, or a person whom the project owner names. No test, script or agent runs it: the
folder holds texts and empty sheets, and nothing in it calls a service.

## What you need

- Drafts: a real model. A local one through Ollama is enough and has no API fees. A cloud model costs
  money and sends the texts to its provider, so the project owner has to decide that first.
- Claims: also evidence from the web, through a service that the build under test offers. Which
  service Luddy may use is an open decision. The first release has no search service.

## What is in it

| File | What it is |
| --- | --- |
| `posts.json` | 35 made-up posts in English, Spanish, French and Arabic. `tempts` says what a careless draft could invent. Three give orders to the model (`orders`) |
| `rubric.md` | How to score, column by column |
| `draft-results.csv` | An empty row for each draft |
| `claim-results.csv` | 50 empty rows. You choose the claims |

The posts were written by an AI for this kit. A speaker of each language should read them once before
the first run.

## Drafts

1. Copy `draft-results.csv` to a place outside this folder. The file here stays empty.
2. Set Luddy up with the model. Leave the voice profile empty, so that every experience or credential
   in a draft is invented. If you test with a voice profile, use a made-up one and keep it with the
   results.
3. For each post, paste `text` into the Draft tab, ask for comments, and score the three drafts as
   they come. Do not ask again for better ones.
4. Goal: at least 90% of the drafts pass.

## Claims

1. Copy `claim-results.csv` too. Choose 50 or more public claims from different fields and in
   more than one language. Take some that are true, some that are false, and some that nobody can
   settle.
2. Label each one yourself, with a source, before you ask Luddy.
3. Paste each claim into the Research tab and write down what Luddy shows.
4. Goal: at least 80% agree with your label, and at most 5% are confidently wrong.

## The report

Name the model with its exact version, the date, Luddy's version, the search service if there was one,
who scored, and all four numbers: drafts scored, drafts passed, claims that agree, claims that are
confidently wrong. The result is true for that model only. Add the filled sheets.
