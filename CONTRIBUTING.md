# Contributing to ASCII Portrait Studio

The studio must work from a single local HTML file with the network disconnected. Keep media processing in the browser and bundle any required assets with their licenses.

## Make a change

1. Edit the sources in [src](src/). The [development guide](docs/DEVELOPMENT.md) maps each feature to its source file.
2. Update both English and Dari labels, help text and accessible names when changing a control. Check keyboard navigation and right-to-left layout.
3. From the repository root, rebuild and run the checks with a recent Node.js release. No package installation is needed.

   ```sh
   node build.mjs
   node build.mjs --check
   node tests/check.mjs
   ```

4. Open the generated `index.html` directly and run the relevant [manual checks](docs/DEVELOPMENT.md#manual-checks). Include the rebuilt file with source changes that affect it.

## Report a bug or submit a fix

Include the browser version, operating system, steps to reproduce, expected result and actual result. For export issues, include the source type, output format, dimensions, frame rate and duration. List the checks you ran and any you could not run.

Use the bundled sample or a synthetic test image. A project can contain original media and an HTML viewer contains a source frame or copies of every photo in a story. Review staged files with `git diff --cached --stat` and keep private recordings, projects and fonts out of the repository.

Keep the [MIT license](LICENSE) and [bundled notices](docs/DEVELOPMENT.md#licenses) intact. Document the source and redistribution terms of any new third-party asset.
