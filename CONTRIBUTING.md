# Contributing to Klepsydra

Thanks for taking the time to improve a tool people may one day depend on.
Small, careful changes are welcome.

## Development setup

Requirements: **Node.js 24 or newer** (Klepsydra uses the built-in `node:sqlite`
module).

```bash
git clone https://github.com/ArshDhole/Klepsydra.git
cd klepsydra
npm ci
cp .env.example .env
npm run dev
```

Open <http://localhost:3000> and complete setup. The first run creates
`data/klepsydra.db` and `data/app-secret`.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start Next.js in development mode |
| `npm run build` | Production build |
| `npm run start` | Run the standalone production server |
| `npm run typecheck` | TypeScript, no emit |
| `npm run lint` | ESLint |
| `npm test` | Vitest suite |
| `npm run backup` | Consistent copy of the database and app secret |
| `npm run checkin -- checkin <token>` | Check in from the command line |

## What to work on

- Bug fixes and accessibility improvements are always welcome.
- New outbound channels are welcome if they can be implemented without adding
  a heavy SDK. Add the sender in `lib/channels.ts`, the metadata in
  `lib/channel-meta.ts`, the form schema in `lib/validation.ts`, and tests.
- Changes to the scheduler, encryption, authentication, or delivery pipeline
  need tests and a short explanation of the failure modes they address.
- Please open an issue before starting a large feature so the design can be
  discussed first.

## Code style

- TypeScript strict mode is on. Avoid `any`; prefer explicit types.
- Keep server-only code in `lib/` and mark interactive components with
  `"use client"`.
- Match the existing visual language: ivory paper, forest ink, sage accents.
  Use the tokens in `app/globals.css` rather than new hard-coded colors.
- Never log secrets, decrypted messages, tokens, or channel credentials.
- Add a comment only when it explains *why*, not what the code already says.

## Tests

Run the full suite before opening a pull request:

```bash
npm run typecheck && npm run lint && npm test
```

For UI changes, include a screenshot or a short recording in the pull request.
For delivery changes, describe how you tested the outbound request (a local
receiver is fine).

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep the diff focused. Separate refactors from behaviour changes.
3. Update documentation when you change configuration, APIs, or channels.
4. Add an entry to `CHANGELOG.md` under `Unreleased` for user-visible changes.
5. Make sure CI is green.

## Security

Please do not open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).

## License

By contributing, you agree that your contribution is licensed under the MIT
License.
