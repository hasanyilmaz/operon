import type { TFile } from 'obsidian';

export class MarkdownSourceBusy extends Error {}

/** A short-lived, file-owned write port; ordinary task writes keep their existing path. */
export interface TaskMarkdownSource {
 readonly file: TFile;
 /** A verified source classifies its own write failures. Never infer success from a buffer. */
 readonly verifiesWrites?: boolean;
 read(): Promise<string>;
 write(expected: string, next: string, canCommit?: () => boolean): Promise<string>;
}
