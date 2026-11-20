# Command Centre

## Contents

- [Command Centre](#command-centre)
  - [Contents](#contents)
  - [Dependabot Alerts](#dependabot-alerts)
    - [Export all alerts as one JSON array](#export-all-alerts-as-one-json-array)
    - [Count alerts by state/](#count-alerts-by-state)
    - [List open alerts with package, severity, and patched version](#list-open-alerts-with-package-severity-and-patched-version)
    - [Inspect full details for open alerts](#inspect-full-details-for-open-alerts)

---

## Dependabot Alerts

Run these commands from the `ecoride_admin` repository. They require an authenticated `gh` session with access to the repository's security alerts and `jq`. The export includes open and fixed alerts; later commands filter the saved results.

### Export all alerts as one JSON array

```bash
gh api --paginate --slurp \
  'repos/ecoridemw/ecoride_admin/dependabot/alerts?per_page=100' \
  | jq '[.[][]]' > /tmp/ecoride_admin_dependabot_alerts.json
```

### Count alerts by state/

```bash
jq '{
  total: length,
  by_state: (group_by(.state) | map({state: .[0].state, count: length})),
  open_numbers: [.[] | select(.state == "open") | .number]
}' /tmp/ecoride_admin_dependabot_alerts.json
```

### List open alerts with package, severity, and patched version

```bash
jq -r '.[] | select(.state == "open") |
  [
    .number,
    .security_advisory.severity,
    .dependency.package.name,
    .dependency.version_requirement,
    .dependency.scope,
    .security_advisory.ghsa_id,
    .security_vulnerability.vulnerable_version_range,
    (.security_vulnerability.first_patched_version.identifier // "none"),
    .security_advisory.summary,
    .html_url
  ] | @tsv' /tmp/ecoride_admin_dependabot_alerts.json
```

### Inspect full details for open alerts

```bash
jq '[.[] | select(.state == "open") | {
  number,
  dependency,
  security_advisory: {
    ghsa_id: .security_advisory.ghsa_id,
    summary: .security_advisory.summary,
    description: .security_advisory.description,
    severity: .security_advisory.severity
  },
  security_vulnerability,
  html_url
}]' /tmp/ecoride_admin_dependabot_alerts.json
```
