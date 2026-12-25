# 0001: Plain JavaScript with no build step

**Context.** The extension has one small screen, and the owner is learning JavaScript while building it.

**Decision.** Write plain JavaScript modules and load `extension/` straight into Chrome. No TypeScript, framework or bundler. ESLint and Prettier are development tools only.

**Consequences.** The code in the editor is exactly the code that runs, so debugging is simpler. Types are only JSDoc comments, so tests have to catch more mistakes. Node tests can import the same files Chrome uses.
