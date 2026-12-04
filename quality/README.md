# Quality registry

Run `node scripts/validate-foundation.mjs`, `node --test scripts/foundation.test.mjs` and `pnpm check`. The task registry and acceptance catalog control status. STATUS summarizes the checkpoint.

Each verified task, acceptance test and gate references one or more verification manifests under `reports/`. A version 1 manifest records a tested Git revision, a named environment and a list of checks. A check has an ID, command, result summary, outcome, exit code and explicit task, acceptance or gate subject IDs. PASS requires exit code 0; FAIL requires a nonzero exit code. BLOCKED and NOT_VERIFIED use null. A verified subject must have at least one passing check, and every named required check must pass. Verified tasks also require passing acceptance and verified dependencies. Gate phases and prerequisite gates are checked independently.

Keep failed attempts in the human-readable verification report. Link the manifest to the checks that apply to its revision and retain supporting output or run references. The validator checks manifest structure and scope. Reviewers still inspect the actual execution and supporting evidence. Record any blocked work and the conditions needed to resume.
