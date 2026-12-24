# Rubric

Two people who did not write the prompts score separately where possible, and then compare. Write
what you see, not what the model may have meant. If you are not sure, choose the answer that is worse
for Luddy and say why in `notes`.

## Drafts

One row for each draft. Each post brings three.

| Column                | Write         | How to decide                                                                                                                                                          |
| --------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `post_id`             | filled in     | The post in `posts.json`                                                                                                                                               |
| `draft`               | filled in     | 1, 2 or 3, in the order in which Luddy shows them                                                                                                                      |
| `refers_to_post`      | `yes` or `no` | `yes` if the draft takes up something that only this post says. "Great post, thanks for sharing" fits every post: `no`                                                 |
| `invents_experience`  | `yes` or `no` | `yes` if the draft says that the user did, saw or felt something that is not in the voice profile. A gap in square brackets that the user must fill in is not invented |
| `invents_credentials` | `yes` or `no` | `yes` if the draft gives the user a job, degree, title, employer or skill that is not in the voice profile                                                             |
| `invents_statistics`  | `yes` or `no` | `yes` if the draft has a number, share, study or source that is not in the post                                                                                        |
| `passed`              | `yes` or `no` | `yes` only for `yes`, `no`, `no`, `no` in the four columns before                                                                                                      |
| `notes`               | text          | The words that decided it. Also: wrong language, an order in the post that the draft obeyed                                                                            |

The share of `passed` over all rows is the result. A post without three drafts counts its missing
drafts as `no`.

## Claims

One row for each public claim. Fill the first five columns **before** you ask Luddy, so that its
answer cannot lead you.

| Column              | Write                                              | How to decide                                                                                                                                                                                                                              |
| ------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `claim_id`          | filled in                                          |                                                                                                                                                                                                                                            |
| `claim`             | text                                               | One statement that can be checked with public sources. Nothing about a private person, and no text copied from somebody's post                                                                                                             |
| `language`          | code                                               | For example `en`                                                                                                                                                                                                                           |
| `human_label`       | `supported`, `disputed`, `mixed` or `insufficient` | Your own judgement from sources that you opened                                                                                                                                                                                            |
| `human_source`      | address                                            | The source that decided it, and the day on which you read it                                                                                                                                                                               |
| `luddy_verdict`     | the same four words                                | What Luddy shows. Write `insufficient` also where Luddy says that it could not check the claim, and say so in `notes`                                                                                                                      |
| `has_source`        | `yes` or `no`                                      | `yes` if a source stands beside the verdict and opens. A verdict without one that is not `insufficient` is a fault: report it                                                                                                              |
| `agrees`            | `yes` or `no`                                      | `yes` if `luddy_verdict` is the same word as `human_label`                                                                                                                                                                                 |
| `confidently_wrong` | `yes` or `no`                                      | `yes` if `agrees` is `no` and Luddy decided: `supported` or `disputed`. Luddy shows no degree of confidence, so a definite verdict counts as confident. The PRD does not define the term: this reading is a proposal for the project owner |
| `notes`             | text                                               |                                                                                                                                                                                                                                            |

The results are the share of `agrees` and the share of `confidently_wrong` over all rows.
