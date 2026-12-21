# CodeBroil

CodeBroil helps developers know the code they built (often with AI help): they **Learn** it in short **Steps**, or take an **Interview**, a tricky quiz with points.

## Runs

**Interview**:
A quiz of 5, 10, 20 or 50 **Questions**, or enough for **Every file**, about one **Scope**, for one **Audience**, in English. It can end early; one that stops without finishing is **Abandoned**.
_Avoid_: Test, exam

**Learn**:
A run of 5, 10, 20 or 50 **Steps**, or enough for **Every file**, explaining one **Scope** for one **Audience**.
_Avoid_: Recap, tutorial, study mode

**Run**:
One **Interview** or one **Learn**. A run can be built on the one before: an **Interview** on the **Steps** just learned, or a **Learn** on the **Questions** missed.

**Audience**:
Who the words are for, shown to the user as "Level". It sets the vocabulary, what matters and how deep it goes, not how much text there is. Five: Non-developer, Junior dev, Mid-level dev, Senior dev, and Recruiter (a different style, not a higher level).
_Avoid_: Persona, role

**Project**:
The codebase a **Run** is about, identified by its git remote or, without one, by its folder.

**Scope**:
The part of the **Project** the user picks before a **Run**: folders, files or packages, or everything when the **Project** is small enough.
_Avoid_: Focus, filter

**Every file**:
A size of **Run** that covers every code file of the **Scope**, up to 50 **Questions** or **Steps**. Small files share one.
_Avoid_: Full, complete

## Content

**Kind**:
How wide a **Question** or a **Step** looks: Big picture (the whole **Scope** and how its files work together), Whole file (what one file is responsible for) or Detail (some lines). A **Run** goes from broad to narrow and is mostly not Detail.

**Question**:
A prompt about cited code, whole files or lines, with four options, A to D, of which exactly one is correct. The wrong ones are meant to tempt someone who only skimmed the code.

**Explanation**:
Why the correct option is right and where the trap is, shown after every answer.

**Step**:
One explanation in **Learn**, about cited code, whole files or lines: the main point, then titled sections, with at most two **Key terms**.

**Key term**:
A word a **Step** explains in plain words.

## Points

**Outcome**:
How a **Question** went: right (+1), wrong (−0.5) or skipped (0).

**Points**:
The sum of all **Outcomes**.

**Grade**:
**Points** as a share of one per **Question**: Not yet, Getting there (40%), Solid (70%), Interview-ready (90%). An **Interview** ended early is graded on the **Questions** reached.

## Record

**Record**:
The ordered history of one **Run**, with the cited excerpts. Results and history are derived from it.

**Abandoned**:
The status of a **Run** that stopped before its end without the user ending it.
