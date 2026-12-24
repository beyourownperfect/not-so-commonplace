# Not So Commonplace — Your Quiet Second Brain

A calm, handwritten digital **commonplace book** inspired by **Ryan Holiday** and **Robert Greene's** analog index-card systems. Built local-first, deployed free through **GitHub Pages**, and backed up durably to your own **private GitHub repository**.

## Features

- **PDF Highlight Extraction**: Drop any `.pdf` book to automatically extract embedded highlights, margin notes, highlight colors, exact page coordinates (`quadPoints`), and surrounding context paragraphs — 100% locally in your browser.
- **EPUB Reader & Companion Imports**: Since standard `.epub` files do not embed user highlights inside the binary, uploading an `.epub` opens a serene built-in reader where you can select passages or click paragraphs to capture highlights. Also supports **Kindle `My Clippings.txt`**, **KOReader JSON**, and **Markdown / plain text** exports.
- **The Sorting Desk** *(Incubation Workflow)*: Triage one ruled 4×6 card at a time. Classify as *Craft & Prose*, *Self-Contained Quote*, *Idea & Anecdote*, or *Personal Reflection*; assign emergent themes in the top-right corner; pick Robert Greene–style pastel card stocks; add handwritten marginalia; or let go to a recoverable **Trash Bin**.
- **Theme Boxes & Library Shelf**: Browse by theme (with color-mix spectrum dots), author, book, or favorites. Draw random cards in the **Shuffle** flip-card ritual.
- **Exact Source Backtracking**: Click any card's source footer to view its saved context snippet, related **Echoes from other books**, and (when the file is local) the exact PDF page with your highlight illuminated in amber.
- **Peaceful Knowledge Constellation**: Lightweight `d3-force` graph connecting Themes ↔ Books ↔ Authors ↔ Cards.
- **Dual Web Audio Soundscape**: Toggle slow synthesized **birdsong + soft breeze**, and switch between *Cozy Game* (satisfying *chink*, bubbly *plop*, playful *oink* milestones!), *Wooden Desk*, or *Silent* SFX packs.
- **Indestructible Backups**: Local **IndexedDB** + one-click **JSON** and **Markdown Vault ZIP** exports + optional **Private GitHub Repo Sync** (fine-grained token stored only in your browser).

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

## Setting Up Private Cloud Sync (Optional)

1. Create a **separate private** GitHub repository (e.g., `not-so-commonplace-vault`).
2. Create a fine-grained Personal Access Token with **Contents: Read and write** scoped *only* to that private repo.
3. Open the **Cloud icon** in Not So Commonplace, fill in username, repo name, and token, and click **Merge & Commit to GitHub**. Your token never leaves your browser.
