# Task - Fixing Driver Verification Scheduling in Pending Approvals Page for Drivers

This is is two-layer fix, similar to the previous one regarding the heatmap and estimate intents in the driver-admin platform. The first layer is to fix the scheduling mechanisms in the services/api and then in the driver-admin to match that.

- Our app and api are workign like oil in an engine, everythign is working as intended icluding the hexagons...although they do stack, they are better spaced and i will work on them continously to make them look better, 
- Scheduling, by schedulign we mean something ery simple. We want that when drivers register through the driver app, they are able to see a schedule of their upcoming verifaction appointments
  - Drivers that have registered become pending approvals, which requires an admin user to get into the dahboard, view their submission and approve it
  - We have an interesting take on this: admin users must be able to
    - Select batches of drivers and press view all, which allows them to enter the driver details view wheere they can easily scroll between the driver details of one driver or another ("View all")
    - The same selection must also allow the admin user to slect batches of drivers to approve or disapprove i natches ("Approve all" or "Reject all")
    - The same selection features must allow the admin user to be able to press a button to generate reports for the drivers same as they would for one driver, but for all teh drivers selsected. These can then be downloaded as a .zip file containing all the individual driver reports in pdf format (we already have a report generation system in place for individual drivers, we just need to scale it to batches of drivers) "Print reports"
    - Be able to slect all the drivers and send them all an SMS or email at once to say "Hey you have an upcoming appointment on this date, please be there" ("Send SMS" or "Send email"). What the admin user the sees on the right of the Pending approvals page is they see a calendar where they can choose a date for the selcted batch of drivers, a data and time and also choose a place using google maps (the google maps in an embedded tile below the calendar). Once they ahve selected these details, they can then send a message to teh drivers with the details of their appointment. This is a very important feature because it allows us to easily communicate with the drivers and ensure that they are aware of their upcoming appointments, which can help reduce no-shows and improve the overall efficiency of the verification process. In the messsage, clear instructions must be sent to say 
    """We seek to inspect your vehicle + documentation to verify your eligibility to drive with Ecoride.
    Please attend the following appointment: Date: [selected date], Time: [selected time], Location: [selected location with google maps link for easy navigation]. If you have any questions, please contact us at admin@ecoridemw.com." - This must be 1 email with many bcc not separate emails to each target."""
    - From the drivers app registration endpoint, we want to attach a sendsmsasync, which tells the drivers registering that they have registered for ecoride but will need to be verified and to expect a message via email with details of their vehicle and other inspections.
  - If a admin clicks on an unapproved drivers card and is taken to their view drivers, then the approval, reject buttons must be thre but also "Add to schedule batch"...which allows the above mentioned scheduling features to be applied to this driver as well as any other drivers that are added to the batch.
  - This way our app is extremely agile and flexible for the admin users to manage the pending approvals and schedule them for verification appointments in batches, which is much more efficient than doing it one by one.

## To do

- No toy implementations, we want to solve real-problems with real solutions that can be implemented in the codebase and deployed to production.
- If changes require architectural changes, first let me review them and then we push them into the exisitng architecture
- Read the current architecture then spit out a prompt which encapsulates all the issues outlined above, I will then use this prompt to make a detaield plan and then we can execute on it together
- Context
  - api: ecoride/services/api (.net 8 C# backend, pgsql database, REST API, servicebus message queue, singalr realtime adminhub and ridehub)
  - admin: ecoride/driver-admin (typescript with vite, react, tailwind etc., pure dashboard style app for internal use by the ecoride team to manage drivers, rides, and platform configs)

## To not do

- No hallucination, if unclear please ask for clarification.