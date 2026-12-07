export type IdentityType = "author" | "committer";

export interface GitIdentity {
  name: string;
  email: string;
  commitCount: number;
  authorCount: number;
  committerCount: number;
}

export interface IdentityMapping {
  existingName: string;
  existingEmail: string;
  replacementName: string;
  replacementEmail: string;
  applyToAuthor: boolean;
  applyToCommitter: boolean;
}

export interface DateConfiguration {
  mode: "preserve" | "older-than" | "rewrite-all";
  cutoffDate?: string;
  targetDate?: string;
  author: boolean;
  committer: boolean;
}

export interface RepositoryInspection {
  path: string;
  name: string;
  branches: string[];
  tags: string[];
  remotes: Array<{ name: string; url: string }>;
  identities: GitIdentity[];
  authorIdentities: GitIdentity[];
  committerIdentities: GitIdentity[];
  totalCommits: number;
  hasLfs: boolean;
  hasSubmodules: boolean;
  signedCommits: number;
  repositorySizeBytes: number;
  warnings: string[];
}

export interface MigrationConfig {
  source: { kind: "local"; path: string } | { kind: "github"; url: string };
  mappings: IdentityMapping[];
  dates: DateConfiguration;
}

export interface MigrationReport {
  success: boolean;
  stages: Array<{ name: string; status: "pending" | "running" | "complete" | "failed"; detail?: string }>;
  sourcePath: string;
  workspacePath?: string;
  rewrittenCommits: number;
  branchesBefore: string[];
  branchesAfter: string[];
  tagsBefore: string[];
  tagsAfter: string[];
  fsckPassed: boolean;
  bundleVerified: boolean;
  warnings: string[];
  errors: string[];
}

export interface DependencyStatus {
  git: { available: boolean; version?: string; guidance: string };
  python: { available: boolean; version?: string; guidance: string };
  filterRepo: { available: boolean; version?: string; guidance: string };
  ready: boolean;
}
