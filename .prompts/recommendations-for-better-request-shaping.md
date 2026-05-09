# Task - Recommendations for Better Request Shaping and API Optimization

Act as a principal software engineer and plan to fix the below issues.

- my api logs are showing something quite distinct in that several endpoints get hit with repeated requests of the same type in the same timeframe - the danger with this is ofcourse obvious - poll-spam can cause bandwidth to be eaten at critical times. We'd like to either collect these repeated requests into a single request fro all the pages that need specific data from one endpoint, rather than hittign it 3 times in the same second we can hit it once with the data required. This is ofcourse very important.

- Example of api logs from the only having one admin user logged in.
[17:54:47 INF] HTTP GET /api/admin/finances/overview responded 200 in 142.1834 ms
[17:54:48 INF] HTTP OPTIONS /api/admin/system-configurations responded 204 in 0.0537 ms
[17:54:48 INF] HTTP OPTIONS /api/admin/finances/payment-providers responded 204 in 0.0344 ms
[17:54:48 INF] HTTP OPTIONS /api/admin/pricing-rules responded 204 in 0.0229 ms
[17:54:48 INF] HTTP OPTIONS /api/admin/system-configurations/catalogue responded 204 in 0.0292 ms
[17:54:48 INF] HTTP GET /api/admin/system-configurations/catalogue responded 200 in 26.0147 ms
[17:54:48 INF] HTTP GET /api/admin/finances/payment-providers responded 200 in 32.5776 ms
[17:54:48 INF] HTTP GET /api/admin/system-configurations responded 200 in 44.2129 ms
[17:54:48 INF] HTTP GET /api/admin/pricing-rules responded 200 in 58.9565 ms
[17:54:50 INF] HTTP GET /api/admin/system-configurations/catalogue responded 200 in 2.9647 ms
[17:54:50 INF] HTTP GET /api/admin/system-configurations responded 200 in 8.5352 ms
[17:54:50 INF] HTTP GET /api/admin/pricing-rules responded 200 in 9.7857 ms
[17:54:50 INF] HTTP GET /api/admin/finances/payment-providers responded 200 in 6.4676 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/corporate-driver-requests responded 204 in 0.0523 ms
[17:54:53 INF] HTTP OPTIONS /api/compliance/documents/pending responded 204 in 0.0175 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/drivers responded 204 in 0.0176 ms
[17:54:53 INF] HTTP GET /api/compliance/documents/pending responded 200 in 104.2684 ms
[17:54:53 INF] HTTP GET /api/admin/corporate-driver-requests responded 200 in 111.6353 ms
[17:54:53 INF] HTTP GET /api/admin/drivers responded 200 in 122.9525 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/stats responded 204 in 0.0329 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/rides/live responded 204 in 0.0140 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/stats/pulse responded 204 in 0.0127 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/stats/growth responded 204 in 0.0145 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/stats/charts responded 204 in 0.0160 ms
[17:54:53 INF] HTTP OPTIONS /api/admin/stats/charts responded 204 in 0.0134 ms
[17:54:53 INF] HTTP OPTIONS /api/promotions/admin/stats responded 204 in 0.0129 ms
[17:54:53 INF] HTTP GET /api/promotions/admin/stats responded 200 in 12.6777 ms
[17:54:53 INF] HTTP GET /api/admin/rides/live responded 200 in 19.6592 ms
[17:54:53 INF] HTTP GET /api/admin/stats/charts responded 200 in 39.8381 ms
[17:54:53 INF] HTTP GET /api/admin/stats responded 200 in 46.7092 ms
[17:54:53 INF] HTTP GET /api/admin/stats/charts responded 200 in 34.5962 ms
[17:54:53 INF] HTTP GET /api/admin/stats/pulse responded 200 in 42.5271 ms
[17:54:53 INF] HTTP GET /api/admin/stats/growth responded 200 in 42.7140 ms
[17:54:54 INF] HTTP OPTIONS /api/compliance/insurance-companies responded 204 in 0.0330 ms
[17:54:54 INF] HTTP GET /api/compliance/insurance-companies responded 200 in 7.0949 ms
[17:54:55 INF] HTTP GET /api/compliance/documents/pending responded 200 in 12.2947 ms
[17:54:55 INF] HTTP GET /api/admin/drivers responded 200 in 14.2782 ms
[17:54:55 INF] HTTP GET /api/admin/corporate-driver-requests responded 200 in 16.6715 ms
[17:54:56 INF] HTTP OPTIONS /api/admin/drivers responded 204 in 0.0460 ms
[17:54:56 INF] HTTP GET /api/admin/stats responded 200 in 30.5103 ms
[17:54:57 INF] HTTP GET /api/admin/drivers responded 200 in 212.1784 ms
[17:54:57 INF] HTTP OPTIONS /api/vehicle-requests responded 204 in 0.0236 ms
[17:54:57 INF] HTTP OPTIONS /api/vehicle-requests responded 204 in 0.0122 ms
[17:54:57 INF] HTTP OPTIONS /api/vehicle-requests responded 204 in 0.0129 ms
[17:54:57 INF] HTTP GET /api/vehicle-requests responded 200 in 103.7923 ms
[17:54:57 INF] HTTP GET /api/vehicle-requests responded 200 in 102.6642 ms
[17:54:57 INF] HTTP GET /api/vehicle-requests responded 200 in 139.0642 ms
[17:54:58 INF] HTTP GET /api/admin/stats responded 200 in 46.0961 ms
[17:54:58 INF] HTTP GET /api/admin/drivers responded 200 in 72.5373 ms
[17:54:59 INF] HTTP GET /api/vehicle-requests responded 200 in 13.9952 ms
[17:54:59 INF] HTTP GET /api/vehicle-requests responded 200 in 20.8185 ms
[17:54:59 INF] HTTP GET /api/vehicle-requests responded 200 in 21.9288 ms
[17:55:00 INF] HTTP OPTIONS /api/fleets responded 204 in 0.0246 ms
[17:55:00 INF] HTTP GET /api/fleets responded 200 in 58.0270 ms
[17:55:01 INF] HTTP OPTIONS /api/admin/stats responded 204 in 0.0161 ms
[17:55:01 INF] HTTP GET /api/admin/drivers responded 200 in 23.1518 ms
[17:55:01 INF] HTTP GET /api/admin/stats responded 200 in 28.1913 ms
[17:55:03 INF] HTTP OPTIONS /api/vehicle-requests responded 204 in 0.0404 ms
[17:55:03 INF] HTTP OPTIONS /api/vehicle-requests responded 204 in 0.0105 ms
[17:55:03 INF] HTTP OPTIONS /api/vehicle-requests responded 204 in 0.0105 ms
[17:55:03 INF] HTTP GET /api/vehicle-requests responded 200 in 15.2831 ms
[17:55:03 INF] HTTP GET /api/vehicle-requests responded 200 in 24.4941 ms
[17:55:03 INF] HTTP GET /api/vehicle-requests responded 200 in 62.2650 ms
[17:55:08 INF] HTTP GET /api/vehicle-requests/my-requests responded 200 in 46.8029 ms
[17:55:31 INF] HTTP OPTIONS /api/admin/stats responded 204 in 0.0355 ms
[17:55:31 INF] HTTP GET /api/admin/stats responded 200 in 25.9940 ms

- Perhaps, we can investigate whether connection pooling for the admin hub would be beneficial in this case, as it would allow us to reuse existing connections for multiple requests rather than opening new ones for each request, which can reduce latency and improve performance. This is especially important for the admin hub which is likely to receive a high volume of requests from the admin users.
- Also, we can possibly optimise the functionality in the api itself by deeply analysing for all endpoints and services that doing n+1 style requests to rather use joins, this is now server optimisation that will make our api a lot more efficient and faster, but also reduce the bandwidth and load on the server. This is also very important.
- Inorder to do this, we must first read and analyse, without reading and analysing this task is no doubt going to be fruitless.
- Also, we are first doing this jsut for the admin ednpoints for now.
- This will require both request reshaping and teh api surface reshaping meaning both driver-admin and the services/api will need to be touched.

## To do

- No toy implementations, we want to solve real-problems with real solutions that can be implemented in the codebase and deployed to production.
- If changes require architectural changes, first let me review them and then we push them into the existing architecture
- Read the current architecture then spit out a prompt which encapsulates all the issues outlined above, I will then use this prompt to make a detailed plan and then we can execute on it together
- Context
  - api: ecoride/services/api (.net 8 C# backend, pgsql database, REST API, servicebus message queue, signalr realtime adminhub and ridehub)
  - admin: ecoride/driver-admin (typescript with vite, react, tailwind etc., pure dashboard style app for internal use by the ecoride team to manage drivers, rides, and platform configs)

## To not do

- No hallucination, if unclear please ask for clarification.