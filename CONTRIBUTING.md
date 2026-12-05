# Contributing to Jarvis

Branch from `main` and submit a pull request with context and verification steps. Use American English for product text, identifiers, documentation, and commit messages.

Use Conventional Commits, such as `feat: add a monthly budget comparison` or `fix: preserve mobile date input width`. Keep unrelated changes out of the same pull request. Protect `main` with the Quality workflow after creating the GitHub repository.

Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, and `npm run test:e2e` before opening a pull request. Use `npm run format` for repository source formatting. Add new timestamped migrations for shared database changes and test them against clean and existing development databases.
