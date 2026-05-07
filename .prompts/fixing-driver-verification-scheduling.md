# Task - Fixing Estimate Intent Heatmap and Estimate Intents in Driver-Admin

This is is two-layer fix, similar to the previous one regarding the heatmap and estimate intents in the driver-admin platform. The first layer is to fix the heatmap and estimate intents themselves in the driuver-admin, and the second layer includes the serices/api where the estimate intents ar stored and disperesed.

- We have now pushed an api-worker to our azure vm. We need desperately to enhance the estimate intents properly in the worker - we had started implementing something but did not finish it
- In order to pre-fill the database with estimate intents, we will create a ps1 script and admin controller endpoint that can pre-fill random estimates for 40 locations around Blantyre, then collate these into our estimate intents db context. This admin controller endpoint must require a bearer token jwt.
- We will then test if the estimate intents are popping up in the openstreetmap heatmap in the driver-admin, and if they are being stored properly in the database.
- We must properly wire in the visualisation in the heatmap in the driver-admin, and ensure that the estimate intents are being shown appropriately on the map with the correct radius and color based on the estimated demand.
- If they are not, we can then debug the UX visualisations.

## To do

- No toy implementations, we want to solve real-problems with real solutions that can be implemented in the codebase and deployed to production.
- If changes require architectural changes, first let me review them and then we push them into the exisitng architecture
- Read the current architecture then spit out a prompt which encapsulates all the issues outlined above, I will then use this prompt to make a detaield plan and then we can execute on it together
- Context
  - api: ecoride/services/api (.net 8 C# backend, pgsql database, REST API, servicebus message queue, singalr realtime adminhub and ridehub)
  - admin: ecoride/driver-admin (typescript with vite, react, tailwind etc., pure dashboard style app for internal use by the ecoride team to manage drivers, rides, and platform configs)

## To not do

- No hallucination, if unclear please ask for clarification.