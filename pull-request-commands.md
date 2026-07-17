gh pr create --base corporate --head main --title "Fixes to both corproate and main admin dashboards" --body "Updates many things regarding data consistency, layouts and background images"
git checkout corporate
gh pr review --approve
git checkout main