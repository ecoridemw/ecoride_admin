# Task - Fixing Driver Vehicle Requests Notifying in Both Admin adn Driver Apps

Act as a principal software engineer and plan to fix the below issue. This is is 3-layer fix, similar to the previous one regarding this in the driver-admin platform. 2nd layer int he driver app and maybe some other relevant tweaks in the api.

- I was needing to send a push notification/signal hub message to driver's whose requests had been rejected...but also to send a message to them (a hub message) that their vehicle addition was rejected, this would help the driver receive the message of their rejection or approval much faster and allow them to be informed...
- Driver app:
  - Need to make sure the driver is abel to "hear" this message
  - To copy exactly the style of the vehicle basic row but to make sure in the vehicle management page we don't just show 1 vehicle but also show the pending vehicles requested clearly. For these pending requests although we copy the vehicle basic info row we grapy out all the text and colours by color filter cs.onSecondary. To show that it is still in-review, otherwise the active vehicles and other vehicles show using the current style.
  - In terms of UX styling, you can respect the EcorideTheme and uniformScale styling
- Admin app:
  - When a driver makes a vehicle request in the vehicle requests page, allow the admin user to tap the driver's name to view all the details of the vehicle request plus to see which other cars the driver owns or drives and how many rides there are on those cars, thus allowing for more informed decision making.
  - From the driver app, vehicle requests which are in add/update mode will now come standard with compliance docs, so we need this also to be shown to the admin properly i.e all details for the vehicle request plus the compliance docs. If you want a template how to present the compliance docs copy them from the driver details page where we show the compliance docs of the driver's current vehicles, but now we show the compliance docs of the vehicle request. This way the admin user can easily see if the driver has uploaded all the necessary documents for their vehicle request and make a more informed decision on whether to approve or reject the request.
  - Please also add a search bar and a date filter similar to the one in the hotspot heatmap inorder to be able to filter dates for approvals in the vehicle requests page. Also wire in the inspection scheduler methods we currently have in both the api and the driver admin - which also accompany some driver app notifications. Wire these into the vehicle requests page so that the admin user can easily schedule an inspection for the driver after approving their vehicle request, this will also trigger a notification to the driver app to inform them of their upcoming inspection appointment.
  - If it does not yet exists, also add a date filter and search bar to the pending approvals page for drivers, this will allow the admin user to easily filter through the pending approvals and find the drivers they want to approve or reject. This will also allow them to easily find the drivers they want to schedule inspections for after approving their vehicle requests.
  - If you need to copy the style of search bar, please check the drivers page and copy that one 
- What have I done myself? (check ecoride/.commits/0.93.4-alpha which shows the new surface of the api in regards to this as i have extensively improved the api)
- All three (ecoride/services/api, ecoride/driver-admin, and ecoride-rider/ecoride_driver) are ready for your edits

## To do

- No toy implementations, we want to solve real-problems with real solutions that can be implemented in the codebase and deployed to production.
- If changes require architectural changes, first let me review them and then we push them into the existing architecture
- Read the current architecture then spit out a prompt which encapsulates all the issues outlined above, I will then use this prompt to make a detailed plan and then we can execute on it together
- Context
  - api: ecoride/services/api (.net 8 C# backend, pgsql database, REST API, servicebus message queue, signalr realtime adminhub and ridehub)
  - admin: ecoride/driver-admin (typescript with vite, react, tailwind etc., pure dashboard style app for internal use by the ecoride team to manage drivers, rides, and platform configs)

## To not do

- No hallucination, if unclear please ask for clarification.