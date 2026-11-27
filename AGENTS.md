# Agent Rules & Guidelines

1. **Commit Frequency**: Commit immediately after each unit of work finishes and the app still compiles, one commit per unit, never batch.
2. **Commit Messages**: Use conventional commit messages (`feat:`, `fix:`, `chore:`, `docs:`, `style:`).
3. **Push Frequency**: Push after every commit.
4. **Git History**: Never force-push or rewrite history; never backdate commits.
5. **Dependencies & Architecture**: No backend, no extra dependencies beyond what the task names.
6. **Screen Scope**: 3 screens only: Vault, Compose modal, Sensor & Security.
7. **Failure Handling**: If a task fails, do not commit broken code: log the problem in `PROGRESS.md`, commit only that log, and continue with the next task.
8. **Autonomous Decision Making**: Never stop to ask the user questions, make the simplest reasonable choice and note it in `PROGRESS.md`.
