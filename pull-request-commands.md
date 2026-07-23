gh pr create --base corporate --head main --title "Fixes to both corproate and main admin dashboards v0.9.7.4" --body "Updates many things regarding data consistency, layouts and background images"
git checkout corporate
gh pr review --approve
git checkout main
