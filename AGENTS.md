# Repository development agreement

- Preserve working functionality; keep changes focused and reversible.
- Use feature branches and pull requests; do not merge failing checks or claim unrun checks passed.
- Read existing documentation and tests before editing. Add regression tests for changed behavior.
- Keep secrets out of source, logs, artifacts and examples. Use environment variables and least-privilege permissions.
- Prefer existing dependencies and architecture. Document significant changes and migration/rollback steps.
- Keep builds reproducible where supported; do not deploy production or publish releases without explicit approval.
- In PRs report tests run, failures, unavailable checks and security/privacy implications.

## ScanIt
- Preserve sensor measurement units, timestamps, export schema and backward compatibility.
- Do not claim clinical validation, infer diagnoses or misrepresent sensor data as ECG.
- Preserve local processing and privacy; never upload measurements by default.
- Run `npm run typecheck`, `npm run mvp:check`, and `npx expo export --platform web`.
- Verify sensor permissions and wake-lock behavior on supported devices; report physical-device tests not run.
