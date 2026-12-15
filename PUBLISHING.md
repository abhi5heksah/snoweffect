# Complete guide: build, license and publish an open source npm package

This guide uses `@abhi5heksah/snoweffect` as the example. Replace `abhi5heksah` and `abhi5heksah` everywhere.

---

## 1. Pick a unique package name

Check that the name is free:

```bash
npm view @abhi5heksah/snoweffect
```

If you get `404 Not Found`, the name is available. If it exists, choose another name or use a scope like `@yourname/@abhi5heksah/snoweffect`
(scoped packages need `npm publish --access public`, which is already set in `publishConfig`).

## 2. Project structure

```
snoweffect/
├── src/
│   ├── index.js        # source code
│   └── index.d.ts      # TypeScript types
├── scripts/build.js    # builds ESM + CJS + browser bundle
├── dist/               # generated, not committed
├── package.json
├── LICENSE
├── README.md
└── .gitignore
```

## 3. Edit package.json

Replace these placeholders: `author`, `repository.url`, `homepage`, `bugs.url`.
Key fields:

| Field | Purpose |
| --- | --- |
| `name` | Package name on npm |
| `version` | Follows semver (MAJOR.MINOR.PATCH) |
| `license` | SPDX id, here `MIT` |
| `main` / `module` / `exports` | Entry points for require / import |
| `unpkg` / `jsdelivr` | File served by CDNs for `<script>` use |
| `files` | Only these files are uploaded to npm |
| `prepublishOnly` | Rebuilds automatically before every publish |

## 4. Build and test locally

```bash
npm run build
npm pack --dry-run      # shows exactly what will be published
npm pack                # creates abhi5heksah-snoweffect-1.0.0.tgz
```

Test in another project without publishing:

```bash
cd ../my-test-site
npm install ../snoweffect/abhi5heksah-snoweffect-1.0.0.tgz
```

Or use `npm link`:

```bash
cd snoweffect && npm link
cd ../my-test-site && npm link @abhi5heksah/snoweffect
```

## 5. Choose and add a license

The `LICENSE` file in the project root is what makes the project legally open source.
Without a license, the code is "all rights reserved" even if it is public on GitHub.

| License | What it allows | Best for |
| --- | --- | --- |
| **MIT** (used here) | Do anything, just keep the copyright + license notice | Libraries you want everyone to use, including companies |
| **Apache-2.0** | Same as MIT plus an explicit patent grant | Projects where patent safety matters |
| **ISC** | Like MIT, shorter wording | Very simple libraries |
| **BSD-3-Clause** | Like MIT, plus no use of author's name for endorsement | Academic or institutional projects |
| **MPL-2.0** | Changes to MPL files must stay open, rest of app can be closed | Middle ground |
| **LGPL-3.0** | Library stays open, can be linked from closed apps | Copyleft libraries |
| **GPL-3.0** | Anything using it must also be GPL (strong copyleft) | You want all derivative work to be open |
| **AGPL-3.0** | GPL plus network/SaaS use triggers sharing | Server software you do not want hosted closed-source |
| **Unlicense / CC0** | Public domain, no conditions | Giving it away with zero restrictions |

For "fully open source and free for everyone", **MIT** is the most common and the best choice for a frontend library.
Pick one at https://choosealicense.com and set the same SPDX id in `package.json` (`"license": "MIT"`).

Also remember to put your name and year in the `LICENSE` file.

## 6. Put the code on GitHub

```bash
git init
git add .
git commit -m "feat: initial release"
git branch -M main
git remote add origin https://github.com/abhi5heksah/snoweffect.git
git push -u origin main
```

Create the empty repo first on github.com (public, no README, no license, since you already have them).
Add topics such as `snow`, `christmas`, `javascript`, `npm-package`, and enable Issues.

## 7. Create an npm account

1. Sign up at https://www.npmjs.com/signup
2. Verify your email
3. Enable two-factor authentication (2FA) in account settings. npm requires it for publishing.

## 8. Log in and publish

```bash
npm login
npm publish
```

(`npm publish --access public` is only needed for scoped packages and is already covered by `publishConfig`.)

Check it: https://www.npmjs.com/package/@abhi5heksah/snoweffect
Test the install: `npm install @abhi5heksah/snoweffect`

The CDN link works automatically a few minutes later:
`https://unpkg.com/@abhi5heksah/snoweffect` and `https://cdn.jsdelivr.net/npm/@abhi5heksah/snoweffect`

## 9. Releasing updates (semver)

```bash
npm version patch   # 1.0.0 -> 1.0.1  (bug fix)
npm version minor   # 1.0.1 -> 1.1.0  (new feature, backwards compatible)
npm version major   # 1.1.0 -> 2.0.0  (breaking change)
git push --follow-tags
npm publish
```

You cannot republish the same version number, and you cannot reuse a version after unpublishing it.
Use `npm deprecate @abhi5heksah/snoweffect@1.0.0 "reason"` instead of unpublishing.

## 10. Optional: automatic publishing with GitHub Actions (with provenance)

Create an npm automation token (npmjs.com → Access Tokens → Generate New Token → Granular, publish permission) and add it
to your GitHub repo as a secret named `NPM_TOKEN`. Then add `.github/workflows/publish.yml`:

```yaml
name: Publish to npm
on:
  release:
    types: [published]

permissions:
  contents: read
  id-token: write   # needed for provenance

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          registry-url: https://registry.npmjs.org
      - run: npm run build
      - run: npm publish --provenance --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

Now creating a GitHub Release publishes the package automatically, with a verified provenance badge on npm.

## 11. Make the project feel professional

- `README.md` with install, usage, options, license (done)
- `CHANGELOG.md` listing changes per version
- `CONTRIBUTING.md` and `CODE_OF_CONDUCT.md` (GitHub can generate these under Insights → Community Standards)
- A live demo on GitHub Pages or CodeSandbox, linked in the README
- A GIF or screenshot at the top of the README
- Issue and PR templates in `.github/`
- Badges (npm version, downloads, license)

## 12. Final checklist before `npm publish`

- [ ] Name is available on npm
- [ ] `author`, `repository`, `homepage`, `bugs` updated
- [ ] Your name and year in `LICENSE`
- [ ] `npm run build` works and `npm pack --dry-run` shows only `dist/`, `README.md`, `LICENSE`, `package.json`
- [ ] Tested in a real site
- [ ] 2FA enabled on npm
- [ ] Code pushed to GitHub
