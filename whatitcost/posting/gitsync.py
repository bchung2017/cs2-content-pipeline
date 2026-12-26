"""Git steps for the poster machine: get the latest queue before a post, publish the result after it."""
import subprocess

from .config import REPO


class GitError(Exception):
    pass


def git(*args, check=True):
    r = subprocess.run(["git", *args], cwd=REPO, capture_output=True, text=True, timeout=600)
    if check and r.returncode:
        raise GitError(f"git {' '.join(args)}: {(r.stderr or r.stdout).strip()}")
    return r.stdout.strip()


def pull(files=()):
    git("pull", "--ff-only")
    for f in files:
        git("lfs", "pull", "--include", f)


def commit_and_push(paths, message):
    git("add", *[str(p) for p in paths])
    if not git("diff", "--cached", "--name-only"):
        return "nothing to commit"
    git("commit", "-m", message)
    git("pull", "--rebase")
    git("push", "origin", "HEAD:main")
    return git("rev-parse", "--short", "HEAD")
