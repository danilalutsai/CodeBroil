# CodeBroil

CodeBroil helps developers know the code they built (often with AI help): they **Learn** it in short **Steps**, or take an **Interview**, a tricky quiz with points.

## Runs

**Interview**:
A quiz of 5, 10, 20 or 50 **Questions**, about one **Scope**, for one **Audience**, in English. It can end early; one that stops without finishing is **Abandoned**.
_Avoid_: Test, exam

**Learn**:
A run of 5, 10, 20 or 50 **Steps**, explaining one **Scope** for one **Audience**.
_Avoid_: Recap, tutorial, study mode

**Focus**:
What a **Run** is about, picked before the mode. Architecture: what each file of the **Scope** is for, what it is built on and how the files work together. Syntax: what the important lines do and why they are written that way.
_Avoid_: Ownership, topic

**Run**:
One **Interview** or one **Learn**, with one **Focus**. A run can be built on the one before: an **Interview** on the **Steps** just learned, or a **Learn** on the **Questions** missed.

**Audience**:
Who the words are for, shown to the user as "Level". It sets the vocabulary, what matters and how deep it goes, not how much text there is. Five: Non-developer, Junior dev, Mid-level dev, Senior dev, and Recruiter (a different style, not a higher level).
_Avoid_: Persona, role

**Project**:
The codebase a **Run** is about, identified by its git remote or, without one, by its folder.

**Scope**:
The part of the **Project** the user picks before a **Run**, from a tree: one or more folders and files, or everything when the **Project** is small enough. In Architecture, a related file from outside it may be shown beside the code, never as the code a **Question** or **Step** is about.
_Avoid_: Filter

## Content

**Kind**:
How wide a **Question** or a **Step** looks. Architecture has Big picture (the whole **Scope** and how its files work together) and Whole file (what one file is responsible for), and starts with Big picture. Syntax is all Detail (some lines).

**Marked lines**:
The part of a file a **Question** or **Step** is about. The page shows the whole file and marks them, so the user reads what matters first.

**Question**:
A prompt about cited code with four options, A to D, of which exactly one is correct. The wrong ones are meant to tempt someone who only skimmed the code.

**Explanation**:
Why the correct option is right and where the trap is, shown after every answer.

**Hint**:
A pointer to where to look, never the answer, shown only when the user asks. It costs 0.25 points, whatever the answer.

**Step**:
One explanation in **Learn**, about cited code: the main point, then titled sections, with at most two **Key terms**.

**Key term**:
A word a **Step** explains in plain words.

## Points

**Outcome**:
How a **Question** went: right (+1), wrong (−0.5) or skipped (0).

**Points**:
The sum of all **Outcomes**, less 0.25 for each **Hint** shown. So with a **Hint**: right +0.75, wrong −0.75, skipped −0.25.

**Grade**:
**Points** as a share of one per **Question**: Not yet, Getting there (40%), Solid (70%), Interview-ready (90%). An **Interview** ended early is graded on the **Questions** reached.

## Record

**Record**:
The ordered history of one **Run**, with the cited excerpts. Results and history are derived from it.

**Abandoned**:
The status of a **Run** that stopped before its end without the user ending it.

**History**:
Every **Record** of the user's **Runs**, finished or not, newest first. A **Learn** can be read again; an **Interview** can be retaken.

**Retake**:
An **Interview** from the **History** answered again in the page alone, with the options in a new order. It is graded like the first time and shown against its **Points**, but not saved and no agent is involved.
