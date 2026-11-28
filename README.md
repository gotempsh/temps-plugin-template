# Temps TypeScript plugin template

Use **Use this template** on GitHub to create your own Temps plugin. No Rust or
npm publication is required. A plugin runs as an ordinary Temps service: Temps
deploys its image like any other app, then an administrator adds that service
as a plugin. Adding a plugin does not require restarting Temps.

## Customize and push

Install [Bun](https://bun.sh/) 1.4.2, then edit `package.json` (plugin name,
version, title, author, repository, description and supported platforms),
`src/index.ts` (manifest, navigation and routes), and `src/page.ts` (sidebar UI).
The example serves its page at `/ui/` and preserves JSON at `/`.

The registry previews come from `temps.screenshots` in `package.json`. Replace
the light/dark PNGs in `assets/` with screenshots of your own plugin, and update
each repository-relative `path`, descriptive `alt`, and optional `caption`.
Capture only the plugin UI: never include credentials, account details, or
private project data. The catalog resolves these paths at the plugin's pinned
Git commit; changes appear after merging and refreshing the GitHub catalog.

```sh
bun install --frozen-lockfile
bun test
bun run check
bun run build
git add package.json bun.lock src README.md
git commit -m "feat: customize plugin"
git push origin main
```

Commit `bun.lock` with the source; the image is built from the lockfile.
Review dependencies and build scripts before running any plugin: building
source executes code from that repository.

## Run it in Temps

The plugin needs no configuration to be reachable. Started without arguments,
the SDK reads what every Temps deployment already receives:

| Variable                | Use                                                    | Default  |
| ----------------------- | ------------------------------------------------------ | -------- |
| `PORT`                  | the port to listen on                                  | `8080`   |
| `TEMPS_API_TOKEN`       | the deployment token; the secret shared with Temps is derived from it | required |
| `TEMPS_PLUGIN_DATA_DIR` | where the plugin keeps its files                       | `/data`  |

Only the health route answers a caller that is not the Temps instance that
deployed the service. Mount the service's volume at `/data` to keep the
plugin's files across deployments.

While developing, build the `Dockerfile` in this directory and add the result
in one step; no registry is needed:

```sh
bunx --bun @temps-sdk/cli plugin add --build
```

For a release, publish an image and add it by digest, so what runs is exactly
what was reviewed:

```sh
bunx --bun @temps-sdk/cli plugin add --image ghcr.io/owner/repo@sha256:<digest>
```

In the console, **Settings > Plugins > Add plugin** takes an image and does the
same. You can also deploy this repository like any other app (Temps builds the
`Dockerfile`), wait for the deployment to be live, and then pick that service
under **Add plugin**. Do not put credentials in the repository URL or commit
them to this repository.

A newly added plugin has no permissions; an administrator grants what it asks
for. The plugin should then appear in the platform sidebar; open it to see the
embedded page.

## Publish an image

The **Publish image** workflow builds the `Dockerfile` for `linux/amd64` and
`linux/arm64` and pushes it to the GitHub Container Registry of this repository
when you push a tag `v<version>` that matches `package.json`. Its summary prints
the image with its digest. Make the package public in the repository's package
settings if other Temps instances should be able to pull it.

## Update a plugin

An update is a new deployment of the same service:

```sh
bunx --bun @temps-sdk/cli plugin add --project <service> --image ghcr.io/owner/repo@sha256:<digest>
```

Temps does not follow it by itself. The plugin stays pinned to the build an
administrator approved, the new build waits with what it asks for beyond the
approved one, and it runs as the plugin only after
`temps plugin approve-update`. Until then the plugin is disconnected.

The **Test plugin** workflow only tests commits and pull requests, including a
build of the image. Neither workflow publishes to npm or needs `NPM_TOKEN` or a
Temps cloud token.
