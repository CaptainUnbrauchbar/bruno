# To-do list of bruno (ref `todo`)

One YAML file per item in `items/`. Do not edit this ref by hand: use `todo` (agent-kit) (see its --help), which
writes every change as one commit with a compare-and-swap and pushes it. The history of this ref is the activity log.

Fields: id, title, kind (finding | task | question), severity (blocker | warn | info), status (open | waiting |
deferred | done), area, next, source (required); when (required for waiting and deferred); parts, target, evidence
(required for findings), physics, refs, created; claimed_by and branch (who works on it, where); done_at, done_by,
resolution, commit (required when done).

`agents/` is the register of the project's agents (`kit agent`), one file per identifier: id, task, branch, session, parent
(who started it), started, ended. An identifier is given out once and never again, so no file is removed here.
