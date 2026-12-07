# Git Migration

The application clones the source into an application-managed temporary directory and never modifies the original repository. Identity rewriting uses `git-filter-repo` commit callbacks. Unselected identities remain unchanged.

Commit rewriting changes commit hashes and every descendant hash. Signed commits become unverifiable. Git LFS pointers remain in project history, but the application does not transfer or rewrite LFS object storage. Submodule commits are pointers only and are not rewritten.
