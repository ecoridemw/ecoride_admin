#!/usr/bin/env python3
"""Populate the GitHub project board from spec.json.

    python3 populate.py            dry run: validates, prints the plan, writes nothing
    python3 populate.py --apply    creates issues, links dependencies, fills the board

Idempotent. state.json (next to this file) records each issue number/URL and
project item ID immediately after its create call; a re-run skips finished
steps and finishes partial ones. Never delete state.json to "start fresh".

Steps:
  0. Validate the spec, the labels, and the project field/option names (read-only).
  1. Create each issue (`gh issue create`); bodies still hold {{dep:KEY}}.
  2. When every issue exists, replace {{dep:KEY}} with issue URLs (`gh issue edit`).
  3. Add each issue to the project, set Status and Size.
  4. Create the draft items (`gh project item-create`), set Status (and Size if given).

Needs `gh` with the `project` token scope.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
DEP = re.compile(r"\{\{dep:([A-Z0-9]+)\}\}")
PAUSE = 1  # seconds between GitHub calls


def gh(*args, write=False):
    """Run gh and return stdout. Sleeps after every call to stay under rate limits."""
    res = subprocess.run(["gh", *args], capture_output=True, text=True)
    time.sleep(PAUSE)
    if res.returncode != 0:
        kind = "write" if write else "read"
        sys.exit(f"gh {kind} failed: gh {' '.join(args[:4])} ...\n{res.stderr.strip()}")
    return res.stdout.strip()


class State:
    def __init__(self, path, persist):
        self.path, self.persist = path, persist
        self.data = {"items": {}}
        if os.path.exists(path):
            with open(path) as fh:
                self.data = json.load(fh)
            self.data.setdefault("items", {})

    def item(self, key):
        return self.data["items"].setdefault(key, {})

    def save(self):
        if not self.persist:
            return
        tmp = self.path + ".tmp"
        with open(tmp, "w") as fh:
            json.dump(self.data, fh, indent=2)
            fh.write("\n")
        os.replace(tmp, self.path)


def validate_spec(spec):
    errors = []
    issues, drafts = spec["issues"], spec["drafts"]
    keys = [i["key"] for i in issues] + [d["key"] for d in drafts]
    issue_keys = {i["key"] for i in issues}
    if len(keys) != len(set(keys)):
        errors.append("duplicate keys in spec")
    for it in issues + drafts:
        k, body = it["key"], it["body"]
        for dep in set(DEP.findall(body)) | set(it.get("depends_on", [])):
            if dep not in issue_keys:
                errors.append(f"{k}: unknown dependency key {dep}")
            if dep == k:
                errors.append(f"{k}: depends on itself")
        text = it["title"] + "\n" + body
        if re.search(r"(?<![\w`/.])@[A-Za-z0-9][\w-]*", text):
            errors.append(f"{k}: contains an @mention")
        if re.search(r"/Users/|/home/|/private/tmp|[A-Z]:\\\\", text):
            errors.append(f"{k}: contains a local absolute path")
        if re.search(r"(?i)(ghp_|github_pat_|BEGIN [A-Z ]*PRIVATE KEY|eyJ[A-Za-z0-9_-]{20,})", text):
            errors.append(f"{k}: looks like it contains a secret")
    for it in issues:
        if not it.get("repo") or not it.get("title") or not it.get("size"):
            errors.append(f"{it['key']}: repo, title and size are required")
    return errors


def validate_remote(spec):
    """Read-only checks against GitHub. Returns (errors, project_id, fields)."""
    errors = []
    owner, number = spec["project"]["owner"], str(spec["project"]["number"])
    project_id = gh("project", "view", number, "--owner", owner, "--format", "json", "--jq", ".id")
    raw = json.loads(gh("project", "field-list", number, "--owner", owner, "--format", "json", "--limit", "100"))
    fields = {f["name"]: {"id": f["id"], "options": {o["name"]: o["id"] for o in f.get("options", [])}}
              for f in raw["fields"]}
    wanted = set()
    for it in spec["issues"] + spec["drafts"]:
        wanted.add((spec["status_field"], it["status"]))
        if it.get("size"):
            wanted.add((spec["size_field"], it["size"]))
    for name, option in sorted(wanted):
        if name not in fields:
            errors.append(f"project has no field named {name!r}")
        elif option not in fields[name]["options"]:
            errors.append(f"field {name!r} has no option {option!r} (has: {', '.join(fields[name]['options'])})")
    for repo in sorted({i["repo"] for i in spec["issues"]}):
        have = set(gh("label", "list", "-R", repo, "--limit", "200", "--json", "name", "--jq", ".[].name").splitlines())
        for label in sorted({l for i in spec["issues"] if i["repo"] == repo for l in i["labels"]}):
            if label not in have:
                errors.append(f"{repo}: label {label!r} does not exist")
    return errors, project_id, fields


def find_existing_issue(repo, title):
    """Recover an issue created just before a crash, so it is not created twice."""
    rows = json.loads(gh("issue", "list", "-R", repo, "--state", "all", "--limit", "20",
                         "--search", f'in:title "{title}"', "--json", "number,title,url"))
    for row in rows:
        if row["title"] == title:
            return row
    return None


def find_existing_draft(owner, number, title):
    rows = json.loads(gh("project", "item-list", str(number), "--owner", owner, "--format", "json", "--limit", "500"))
    for row in rows.get("items", []):
        if row.get("title") == title and (row.get("content") or {}).get("type") == "DraftIssue":
            return row["id"]
    return None


def resolve(body, state):
    return DEP.sub(lambda m: state.item(m.group(1))["url"], body)


def body_file(text):
    fh = tempfile.NamedTemporaryFile("w", suffix=".md", delete=False)
    fh.write(text)
    fh.close()
    return fh.name


def set_field(project_id, fields, item_id, name, option):
    gh("project", "item-edit", "--project-id", project_id, "--id", item_id,
       "--field-id", fields[name]["id"],
       "--single-select-option-id", fields[name]["options"][option], write=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--apply", action="store_true", help="write to GitHub (default: dry run)")
    ap.add_argument("--offline", action="store_true", help="dry run only: skip the read-only GitHub checks")
    ap.add_argument("--spec", default=os.path.join(HERE, "spec.json"))
    ap.add_argument("--state", default=os.path.join(HERE, "state.json"))
    args = ap.parse_args()
    if args.apply and args.offline:
        sys.exit("--offline cannot be combined with --apply")

    with open(args.spec) as fh:
        spec = json.load(fh)
    state = State(args.state, persist=args.apply)
    owner, number = spec["project"]["owner"], spec["project"]["number"]
    sf, zf = spec["status_field"], spec["size_field"]
    issues, drafts = spec["issues"], spec["drafts"]

    mode = "APPLY" if args.apply else "DRY RUN (nothing is written; pass --apply to write)"
    print(f"== {mode} ==")
    print(f"project: {owner} #{number}   spec: {os.path.basename(args.spec)}   state: {os.path.basename(args.state)}")
    per_repo = {}
    for it in issues:
        per_repo[it["repo"]] = per_repo.get(it["repo"], 0) + 1
    print(f"items: {len(issues)} issues (" + ", ".join(f"{r}: {n}" for r, n in sorted(per_repo.items()))
          + f"), {len(drafts)} draft items")

    # 0. Validate before any write.
    print("\n-- step 0: validate")
    errors = validate_spec(spec)
    project_id, fields = None, {}
    if args.offline:
        print("offline: skipped label and project field checks")
    else:
        remote_errors, project_id, fields = validate_remote(spec)
        errors += remote_errors
    if errors:
        for e in errors:
            print(f"ERROR: {e}")
        sys.exit(1)
    print("spec ok: keys unique, dependencies resolve, no @mentions, local paths or secrets")
    if not args.offline:
        print(f"remote ok: labels exist; field {sf!r} has {sorted({i['status'] for i in issues + drafts})}; "
              f"field {zf!r} has {sorted({i['size'] for i in issues + drafts if i.get('size')})}")

    # 1. Create issues.
    print("\n-- step 1: create issues")
    for it in issues:
        key, rec = it["key"], state.item(it["key"])
        if rec.get("url"):
            print(f"skip {key}: exists {rec['url']}")
            continue
        labels = ",".join(it["labels"])
        if not args.apply:
            print(f"would create {key} in {it['repo']} [{labels}] size {it['size']}: {it['title']}")
            continue
        found = find_existing_issue(it["repo"], it["title"])
        if found:
            url = found["url"]
            print(f"recovered {key}: {url} (already on GitHub, missing from state)")
        else:
            path = body_file(it["body"])
            url = gh("issue", "create", "-R", it["repo"], "--title", it["title"],
                     "--body-file", path, "--label", labels, write=True).splitlines()[-1]
            os.unlink(path)
            print(f"created {key}: {url}")
        rec.update(url=url, number=int(url.rstrip("/").split("/")[-1]), repo=it["repo"])
        state.save()

    all_exist = all(state.item(i["key"]).get("url") for i in issues)

    # 2. Replace dependency placeholders once every issue exists.
    print("\n-- step 2: link dependencies")
    for it in issues:
        key, rec = it["key"], state.item(it["key"])
        deps = sorted(set(DEP.findall(it["body"])))
        if rec.get("deps_done"):
            print(f"skip {key}: dependencies linked")
            continue
        if not deps:
            if args.apply:
                rec["deps_done"] = True
                state.save()
            print(f"{key}: no placeholders")
            continue
        if not args.apply or not all_exist:
            print(f"would edit {key}: replace " + ", ".join("{{dep:%s}}" % d for d in deps) + " with issue URLs")
            continue
        path = body_file(resolve(it["body"], state))
        gh("issue", "edit", rec["url"], "--body-file", path, write=True)
        os.unlink(path)
        rec["deps_done"] = True
        state.save()
        print(f"edited {key}: {', '.join(deps)} linked")

    # 3. Board: add issues, set Status and Size.
    print("\n-- step 3: add issues to the project and set fields")
    for it in issues:
        key, rec = it["key"], state.item(it["key"])
        if rec.get("done"):
            print(f"skip {key}: on board, fields set")
            continue
        if not args.apply:
            print(f"would add {key} to project {number}; {sf}={it['status']}; {zf}={it['size']}")
            continue
        if not rec.get("item_id"):
            rec["item_id"] = gh("project", "item-add", str(number), "--owner", owner, "--url", rec["url"],
                                "--format", "json", "--jq", ".id", write=True)
            state.save()
        for flag, name, option in (("status_done", sf, it["status"]), ("size_done", zf, it["size"])):
            if not rec.get(flag):
                set_field(project_id, fields, rec["item_id"], name, option)
                rec[flag] = True
                state.save()
        rec["done"] = bool(rec.get("deps_done"))
        state.save()
        print(f"board {key}: item {rec['item_id']} {sf}={it['status']} {zf}={it['size']}")

    # 4. Draft items.
    print("\n-- step 4: draft items")
    for it in drafts:
        key, rec = it["key"], state.item(it["key"])
        extra = f"; {zf}={it['size']}" if it.get("size") else ""
        if rec.get("done"):
            print(f"skip {key}: draft exists, fields set")
            continue
        if not args.apply or not all_exist:
            print(f"would create draft {key}: {it['title']}; {sf}={it['status']}{extra}")
            continue
        if not rec.get("item_id"):
            item_id = find_existing_draft(owner, number, it["title"])
            if item_id:
                print(f"recovered draft {key}: {item_id}")
            else:
                item_id = gh("project", "item-create", str(number), "--owner", owner, "--title", it["title"],
                             "--body", resolve(it["body"], state), "--format", "json", "--jq", ".id", write=True)
            rec["item_id"] = item_id
            state.save()
        pairs = [("status_done", sf, it["status"])]
        if it.get("size"):
            pairs.append(("size_done", zf, it["size"]))
        for flag, name, option in pairs:
            if not rec.get(flag):
                set_field(project_id, fields, rec["item_id"], name, option)
                rec[flag] = True
                state.save()
        rec["done"] = True
        state.save()
        print(f"draft {key}: item {rec['item_id']} {sf}={it['status']}{extra}")

    if args.apply:
        left = [k for k in [i["key"] for i in issues + drafts] if not state.item(k).get("done")]
        print("\nall items done" if not left else f"\nnot finished, re-run --apply: {', '.join(left)}")
    else:
        print("\ndry run complete: nothing was written to GitHub or to state.json")


if __name__ == "__main__":
    main()
