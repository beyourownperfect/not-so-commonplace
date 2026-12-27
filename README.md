# Not So Commonplace

A digital commonplace book, kept the way Robert Greene and Ryan Holiday keep theirs: collect the best quotes from what you read, say them in your own words, connect them, and build a chapter from them. It runs in the browser, works offline, and keeps everything on your device unless you turn on sync.

## The four steps

1. **Collect.** Drop in a PDF and its highlights come out with their page numbers. Kindle clippings and notebooks, KOReader and ReadEra exports, EPUB books (read and highlight inside the app) and plain text work too.
2. **Say it your way.** The Desk shows ten quotes at a time. Choose what you like about each one, write it in your own words, pick its themes and card color, and file it.
3. **Connect.** Every theme has a drawn cover with its quotes, and quotes that may belong there. Books keeps them by book, in reading order. The graph shows themes, books, authors and quotes as linked dots.
4. **Write the chapter.** On the Tabletop, say in one sentence what the chapter is about, put cards in order, and write beside them: your own words on each quote, and the thought that carries you to the next. Export the chapter with its sources.

## Where your quotes live

Everything stays in the browser (IndexedDB) unless you turn on sync. Clearing the browser's data deletes it, so save a backup or turn on sync. Backups can be saved as JSON or as a Markdown ZIP. Sync goes to a **separate, private** GitHub repository of yours.

## Local Development

```bash
npm install
npm run dev
npm test
npm run build
```

## Deploying via GitHub Pages

1. Push this repository to GitHub on branch `main`.
2. In your repository settings, go to **Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Every push to `main` automatically runs typecheck, unit tests, builds `dist/`, and publishes to `https://<your-username>.github.io/<repo-name>/`.

## Setting up private sync (Optional)

1. Create a **separate private** GitHub repository (e.g., `not-so-commonplace-vault`).
2. Create a fine-grained Personal Access Token with **Contents: Read and write** scoped *only* to that private repo.
3. Open the menu, choose **Backup and sync**, fill in the username, repository name and token, and press **Sync now**. Your token never leaves your browser.
