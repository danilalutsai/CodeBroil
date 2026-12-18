# CodeBroil

CodeBroil runs a mock **Interview** about the user's own code, so developers can practise explaining projects they built (often with AI help) before a job interview.

## Interview

**Interview**:
One sitting in which the user is asked, in the voice of one **Audience**, a fixed number of **Questions** (3, 5, 10 or 25) about a **Project**, in English. It can end early, at the user's request; one that stops without finishing is **Abandoned**.
_Avoid_: Session, quiz

**Audience**:
Who the user is explaining to, chosen before an **Interview** or **Recap** starts. It sets the questions, the depth and vocabulary, and the standard **Answers** are graded by. There are five: Non-developer, Junior dev, Mid-level dev and Senior dev (rising technical depth), and Recruiter (a different style, not a higher level).
_Avoid_: Level, Interviewer, persona, role, panel

**Non-developer**:
The **Audience** that cares what the code does for its users, in plain words without jargon.

**Junior dev**:
The **Audience** that wants the main flows walked through step by step, in basic terms.

**Mid-level dev**:
The **Audience** that wants to know why an approach was chosen, what breaks if something changes, and how it is tested.

**Senior dev**:
The **Audience** that wants architecture, scale, failure cases and trade-offs, in precise terms.

**Recruiter**:
The **Audience** that wants the story behind the work: the problem, the key choices, the hardest part and what the user would change.
_Avoid_: Job interviewer, HR

**Project**:
The codebase an **Interview** is about, identified by its git remote (one project whatever the URL form) or, without one, by its folder.
_Avoid_: Repo, codebase

**Focus**:
The folder or feature an **Interview** is limited to, required when the **Project** is too big to cover whole.
_Avoid_: Scope, filter

**Topic**:
A named part of the code (for example "answer grading") with its files, declared at the start of an **Interview** or a **Recap**. Every **Question** and every part of a **Recap** belongs to one **Topic**.
_Avoid_: Area, module, section

**Question**:
One prompt, in the voice of the **Interview**'s **Audience**, about specific lines of code in one **Topic**.

**Answer**:
The user's typed reply to a **Question**.

**Hint**:
A single nudge, pitched at the **Interview**'s **Audience**, that the user may request once per **Question**. It only helps: it never changes the **Verdict**.

**Recap**:
A written explanation of a **Project** or its **Focus**, split by **Topics**, pitched for one **Audience**. Each **Topic** part has an explanation, cited excerpts and **Key terms**.
_Avoid_: Summary, tutorial, study session, study mode

**Key term**:
A word from the code or its field that a **Recap** explains in plain words.
_Avoid_: Jargon, definition

## Outcomes

**Outcome**:
How a **Question** ended: a **Verdict** or **Skipped**. Every **Outcome** counts toward the **Interview**'s total.

**Verdict**:
The grade of an **Answer**: good, partly right or weak. It judges whether the **Answer** is correct and on point for the **Audience**, never how long it is.
_Avoid_: Score, mark

**Skipped**:
The **Outcome** when the user declines to answer. It is not a weak **Verdict**: it means "unknown".

**Feedback**:
What the user sees after an **Outcome**: the **Verdict**, what was good, what was missing, the cited lines and the **Strong answer**. After **Skipped**, only the **Strong answer**.

**Strong answer**:
A model reply to a **Question**, pitched at the **Interview**'s **Audience** and hidden until the user asks to see it.
_Avoid_: Correct answer, solution

**Abandoned**:
The status of an **Interview** that stopped before its last **Outcome** without the user ending it.

## Record and report

**Interview record**:
The complete, ordered history of one **Interview**, from start to its last event, including the cited code excerpts. Everything else (**Report**, **Demo replay**) is derived from it.
_Avoid_: Session file, transcript, log

**Report**:
The summary of an **Interview** with at least one **Outcome**: the **Confidence map** and **Study next**. It covers only the **Questions** reached, and says when the **Interview** ended early or was **Abandoned**.

**Confidence map**:
Every declared **Topic** colored by its **Outcomes**: green, yellow or red by **Verdict**, a skipped mark when it has only **Skipped**, grey when never asked.
_Avoid_: Heatmap

**Study next**:
The **Report**'s list of **Topics** to learn, red first, then skipped, then yellow, each with advice from the agent. An **Abandoned** **Interview**'s **Study next** has no advice.

**Demo replay**:
An unedited **Interview record** of CodeBroil's own code, played back on the website so visitors see CodeBroil without installing it.
