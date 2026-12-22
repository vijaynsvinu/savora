# Savora

A local-first restaurant management app: counter billing, menu, kitchen tickets, inventory, staff, expenses and reports. One PC at the restaurant runs the server and keeps the data; staff use the web app or the phone app over the restaurant Wi-Fi, and the owner can reach it from anywhere through a Cloudflare Tunnel.

This repository is the **starting setup only**. The apps are the plain starter templates, and the feature work follows [docs/feature-plan.md](docs/feature-plan.md) and [docs/BUILD-NOTES.md](docs/BUILD-NOTES.md).

## Layout

| Folder                | What it holds                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/server`         | API server: Express, Prisma on SQLite (better-sqlite3 adapter) and Socket.IO. Serves the built web app. |
| `apps/web`            | Web app: React with Vite (counter, kitchen screen, owner dashboard).                                    |
| `apps/mobile`         | Phone app: React Native with Expo (owner, waiters, attendance).                                         |
| `packages/shared`     | Code shared by all apps: Zod schemas, types, money and tax helpers, permission keys, translations.      |
| `packages/api-client` | Typed API client built on `@savora/shared`.                                                             |
| `packages/tokens`     | Design tokens (colours, spacing, corners, sizes, fonts) from the prototype, as TS and CSS variables.    |
| `packages/config`     | Shared TypeScript and ESLint settings.                                                                  |
| `docker`              | `Dockerfile` (server plus web build in one image) and `docker-compose.yml` (app and cloudflared).       |
| `docs`                | Feature plan, build notes and the clickable prototype.                                                  |
| `.github`             | CI on every pull request, and the release workflow that publishes the Docker image.                     |

## Tools and versions

- **Node 24** (exact version in `.nvmrc`) and **pnpm 10** (exact version in `packageManager` in `package.json`). Install pnpm with `corepack enable` or `npm i -g pnpm@10`.
- **Turborepo** runs tasks across the packages and only redoes what changed.
- **TypeScript 6** everywhere (typescript-eslint does not support TypeScript 7 yet).
- **ESLint and Prettier**, run on staged files before each commit by Husky and lint-staged.

## Getting started

```bash
pnpm install
cp apps/server/.env.example apps/server/.env
pnpm dev            # server on :3000 and web on :5173 (web forwards /api to the server)
pnpm dev:mobile     # Expo dev server for the phone app
```

The server checks its settings when it starts and stops with a clear message if one is missing or wrong. All settings are listed in `apps/server/.env.example`.

## Commands

| Command                             | What it does                                   |
| ----------------------------------- | ---------------------------------------------- |
| `pnpm dev`                          | Runs the server and web app in watch mode      |
| `pnpm dev:mobile`                   | Starts Expo for the phone app                  |
| `pnpm build`                        | Builds everything that changed                 |
| `pnpm lint` / `pnpm typecheck`      | Lint and type check every package              |
| `pnpm check`                        | Lint, type check and build (what CI runs)      |
| `pnpm format` / `pnpm format:check` | Format, or check formatting, with Prettier     |
| `pnpm db:generate`                  | Generates the Prisma client                    |
| `pnpm db:migrate`                   | Creates and applies a migration in development |
| `pnpm docker:build`                 | Builds the Docker image locally                |

## Running on the restaurant PC

The mini PC runs Linux with Docker Engine. Copy `docker/docker-compose.yml` and `docker/.env.example` (as `docker/.env`) to it, then:

```bash
docker compose -f docker/docker-compose.yml up -d                    # app only
docker compose -f docker/docker-compose.yml --profile tunnel up -d   # app and Cloudflare Tunnel
```

Updates: `docker compose -f docker/docker-compose.yml pull && docker compose -f docker/docker-compose.yml up -d`. The container applies database migrations on start, and the SQLite file lives in the `savora-data` volume.

## Releases

Push a version tag such as `v0.1.0`. The release workflow builds the image and publishes it to GitHub Container Registry as `ghcr.io/vijaynsvinu/savora:0.1.0` and `:latest`.
