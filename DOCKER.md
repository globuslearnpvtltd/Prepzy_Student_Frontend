# Running the student app (and the parents, schools and partners portals) in Docker

Files: `Dockerfile`, `docker/start.sh`, `.dockerignore`, `docker-compose.yml`. Plan: the "Prepzy Docker and hosting plan" doc.

## One image for every environment
- The image (`globuslearnindia/prepzy-student-web:<commit>` on Docker Hub) holds the code and its packages, **no settings
  and no finished build**. The same image runs on your Mac, staging and production.
- Next.js writes `NEXT_PUBLIC_*` values into the browser code when it builds, so the container builds on its
  **first start**, with the env file of the server it runs on, mounted at `apps/student-web/.env.production`
  (`docker-compose.yml` mounts `apps/student-web/.env.<APP_ENV>` from the server). The env file never goes into the image.
- The build is kept in the `builds` volume per (image, env file): restarts take seconds. A new image or a changed env
  file builds again (3-6 minutes; the build retries 3 times on the occasional Google Fonts error).
- Image about 2.4 GB (it contains the build tools). The first build needs about 2-3 GB of memory (add swap on small
  servers).

## Env files (on each server only, never in git or the image)
| `APP_ENV` | File mounted |
|---|---|
| `development` | `apps/student-web/.env.development` (your Mac) |
| `staging` | `apps/student-web/.env.staging` |
| `production` | `apps/student-web/.env.production` |

`APP_ENV` is required. Each file's `NEXT_PUBLIC_ENV` must match its environment (it names the login cookies).

## Build and push the image (once per version)
```bash
git status                                    # clean
TAG=$(git rev-parse --short HEAD)
docker buildx build --builder prepzy --platform linux/amd64 -t globuslearnindia/prepzy-student-web:$TAG --push .
```
(`docker buildx create --name prepzy --driver docker-container` once; `linux/arm64` for Graviton servers.)

## Run it on a server
```bash
export APP_ENV=staging                                   # production on production servers
export IMAGE=globuslearnindia/prepzy-student-web:<tag>
docker compose pull
docker compose run --rm student-web build                    # build with this server's settings; the live site keeps running
docker compose up -d                                     # switch: starts in seconds
```
- Changed the env file: `docker compose run --rm student-web build && docker compose up -d --force-recreate`.
- Rollback: the same commands with the previous tag (its build is kept, so it starts at once).
- Locally: `APP_ENV=development docker compose up --build` (builds the image from this folder).
- The port is bound to 127.0.0.1 (nginx on the same server forwards to it). Logs: `docker compose logs -f`.
