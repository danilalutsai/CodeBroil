# CodeBroil

CodeBroil helps developers know the code they built (often with AI help): they **Learn** it in short **Steps**, or take an **Interview**, a tricky quiz with points.

## Runs

**Interview**:
A quiz of 5, 10, 20 or 50 **Questions** about one **Scope**, for one **Audience**, in English. It can end early; one that stops without finishing is **Abandoned**.
_Avoid_: Test, exam

**Learn**:
A run of 5, 10, 20 or 50 **Steps** explaining one **Scope** for one **Audience**.
_Avoid_: Recap, tutorial, study mode

**Run**:
One **Interview** or one **Learn**. A run can be built on the one before: an **Interview** on the **Steps** just learned, or a **Learn** on the **Questions** missed.

**Audience**:
Who the words are for, shown to the user as "Level". It sets the vocabulary and what matters, not how much text there is. Five: Non-developer, Junior dev, Mid-level dev, Senior dev, and Recruiter (a different style, not a higher level).
_Avoid_: Persona, role

**Project**:
The codebase a **Run** is about, identified by its git remote or, without one, by its folder.

**Scope**:
The part of the **Project** the user picks before a **Run**: folders, files or packages, or everything when the **Project** is small enough.
_Avoid_: Focus, filter

## Content

**Question**:
A prompt about a few cited lines with four options, A to D, of which exactly one is correct. The wrong ones are meant to tempt someone who only skimmed the code.

**Explanation**:
Why the correct option is right and where the trap is, shown after every answer.

**Note**:
An optional line the user adds to the option they chose. Accepted when it is correct and adds something to that answer.

**Step**:
One short explanation in **Learn**, about a few cited lines, with at most two **Key terms**.

**Key term**:
A word a **Step** explains in plain words.

## Points

**Outcome**:
How a **Question** went: right (+1), wrong (−0.5) or skipped (0).

**Points**:
The sum of all **Outcomes**, plus 0.25 for every accepted **Note** on a right answer.

**Grade**:
**Points** as a share of one per **Question**: Not yet, Getting there (40%), Solid (70%), Interview-ready (90%). An **Interview** ended early is graded on the **Questions** reached.

## Record

**Record**:
The ordered history of one **Run**, with the cited excerpts. Results and history are derived from it.

**Abandoned**:
The status of a **Run** that stopped before its end without the user ending it.
