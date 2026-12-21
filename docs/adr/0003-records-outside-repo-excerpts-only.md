# Records live outside the repo and store excerpts only

Records are written to `~/.codebroil/<project>/`, never inside the Project, so results (including bad ones) can't be committed by accident. A record stores only the cited lines plus a little context, with the commit hash and a dirty flag, never whole files (of a file cited as a whole, its first 40 lines), and the server refuses to cite gitignored or secret-looking files (`.env`, `*.pem`). This keeps the "code never leaves your machine" promise narrow and checkable, including for the v2 upload.

## Whole files on the page

During a run the page shows cited files whole, because knowing an app means knowing its files. The page reads them from the local server when it needs them, only files the run cites, through the same checks. They are not saved. So the history shows excerpts, which also stay true when the file changes later.
