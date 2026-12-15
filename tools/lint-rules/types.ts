export interface Violation {
  readonly check: string;
  readonly file: string;
  readonly line?: number;
  readonly message: string;
}

/** A repo file with its path (forward slashes, relative to the repo root) and text, if text. */
export interface RepoFile {
  readonly path: string;
  readonly text: string | null;
}
