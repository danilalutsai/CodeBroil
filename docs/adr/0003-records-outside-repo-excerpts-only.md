# Interview records live outside the repo and store excerpts only

Interview records are written to `~/.codebroil/<project>/`, never inside the Project, so Answers (including weak ones) can't be committed by accident. A record stores only the cited lines plus a little context, with the commit hash and a dirty flag, never whole files, and the server refuses to cite gitignored or secret-looking files (`.env`, `*.pem`). This keeps the "code never leaves your machine" promise narrow and checkable, including for the v2 upload.
