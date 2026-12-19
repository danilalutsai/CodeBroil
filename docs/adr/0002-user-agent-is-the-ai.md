# The user's own agent is the AI

CodeBroil has no hosted LLM. It is an MCP server: the user's own agent (Claude Code, Codex, Cursor, Copilot) reads the code and writes the Questions and Steps, so the user pays for the AI and big private Projects work. The server owns everything that must be consistent: the Audience rules, the word limits, citations, points, storage.

## The quiz is graded by the server

The agent sends each Question with its correct option. The server shuffles the options, keeps the correct one from the page until the user has answered, and grades the click itself. So an answer is graded at once and always the same way, and the position of the correct option says nothing. The agent judges only Notes, which the user does not have to wait for.

## Consequences

How tricky and how true the Questions are depends on the user's model; CodeBroil can only constrain it through rules and validation. It cannot check that the option marked correct really is.
