/**
 * Phase 2E pluggable adapter contract for optional cross-device binary PDF/EPUB storage.
 * Keeping binary books separate from the GitHub JSON vault keeps Git history tiny and fast.
 *
 * Planned adapters:
 * - Google Drive (`drive.file` scope) — free 15GB, zero credit card, browser OAuth2
 * - Cloudflare R2 (via tiny presigned-URL Worker) — 10GB free, zero egress fees
 */
export interface BinaryStorageAdapter {
  id: 'gdrive' | 'r2';
  isConfigured(): boolean;
  testConnection(): Promise<void>;
  hasFile(sha256: string): Promise<boolean>;
  uploadFile(sha256: string, file: Blob, fileName: string): Promise<void>;
  downloadFile(sha256: string): Promise<Blob>;
  deleteFile(sha256: string): Promise<void>;
}
