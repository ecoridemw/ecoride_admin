# Ecoride System Configuration Reference

<table class="doc-meta">
<tr><td>Document</td><td>General Settings reference (System Configurations, General Settings tab)</td></tr>
<tr><td>Version</td><td>1.0</td></tr>
<tr><td>Date</td><td>03-11-2026</td></tr>
<tr><td>Audience</td><td>Ecoride administrators and super administrators</td></tr>
<tr><td>Classification</td><td>Internal: administrators only</td></tr>
<tr><td>Source of truth</td><td>Ecoride API configuration catalogue and the services that read each key</td></tr>
</table>

This reference covers every setting on the **General Settings** tab of the System Configurations page. It explains what each key controls, which app notices a change, and what to check before changing it. Pricing rules have their own reference document.

## Contents

<!-- toc -->
- [Ecoride System Configuration Reference](#ecoride-system-configuration-reference)
  - [1. About this reference](#1-about-this-reference)
    - [1.1 Scope](#11-scope)
    - [1.2 How to read an entry](#12-how-to-read-an-entry)
    - [1.3 Who can change what](#13-who-can-change-what)
  - [2. How a value takes effect](#2-how-a-value-takes-effect)
    - [2.1 Resolution order](#21-resolution-order)
    - [2.2 Staged changes and confirmation](#22-staged-changes-and-confirmation)
    - [2.3 When apps pick up a change](#23-when-apps-pick-up-a-change)
    - [2.4 Short Rides Champion](#24-short-rides-champion)
  - [3. Rider App](#3-rider-app)
    - [3.1 Features:FavoriteDriversEnabled](#31-featuresfavoritedriversenabled)
    - [3.2 Features:FavoriteDriverConsentRequired](#32-featuresfavoritedriverconsentrequired)
    - [3.3 Features:RiderPhoneNumberHidingEnabled](#33-featuresriderphonenumberhidingenabled)
    - [3.4 RideTypeChanges:Enabled](#34-ridetypechangesenabled)
  - [4. Driver App](#4-driver-app)
    - [4.1 DriverPresence:OnlinePresenceType](#41-driverpresenceonlinepresencetype)
    - [4.2 DriverPresence:OnlineDurationHours](#42-driverpresenceonlinedurationhours)
    - [4.3 Drivers:RegistrationFeeAmountMwk](#43-driversregistrationfeeamountmwk)
    - [4.4 CurrentDriverAppVersion](#44-currentdriverappversion)
    - [4.5 MinimumDriverAppVersionAndroid and MinimumDriverAppVersionIos](#45-minimumdriverappversionandroid-and-minimumdriverappversionios)
    - [4.6 LatestDriverAppVersionAndroid and LatestDriverAppVersionIos](#46-latestdriverappversionandroid-and-latestdriverappversionios)
    - [4.7 EnforceMinimumDriverVersion](#47-enforceminimumdriverversion)
    - [4.8 DriverVersionUpdateMessage](#48-driverversionupdatemessage)
    - [4.9 DriverAppAndroidDownloadUrl and DriverAppIosDownloadUrl](#49-driverappandroiddownloadurl-and-driverappiosdownloadurl)
  - [5. Dispatch](#5-dispatch)
    - [5.1 Dispatch:FirstRoundMinutes](#51-dispatchfirstroundminutes)
    - [5.2 Dispatch:PreferredFirstRoundMinutes](#52-dispatchpreferredfirstroundminutes)
    - [5.3 Dispatch:RetryRoundMinutes](#53-dispatchretryroundminutes)
    - [5.4 Dispatch:MaxRedispatches](#54-dispatchmaxredispatches)
    - [5.5 Dispatch:AutomaticRedispatchEnabled](#55-dispatchautomaticredispatchenabled)
    - [5.6 Dispatch:DriverDecisionTimeSeconds](#56-dispatchdriverdecisiontimeseconds)
    - [5.7 Dispatch:SecondaryDispatchEnabled](#57-dispatchsecondarydispatchenabled)
    - [5.8 Dispatch:SecondaryDispatchLocationMaxAgeMinutes](#58-dispatchsecondarydispatchlocationmaxageminutes)
    - [5.9 AcceptanceThreshold](#59-acceptancethreshold)
  - [6. Automatic Trips](#6-automatic-trips)
    - [6.1 Features:DriverAutomaticTripTransitionsEnabled](#61-featuresdriverautomatictriptransitionsenabled)
    - [6.2 Features:DriverAutomaticTripTransitionsObserveOnly](#62-featuresdriverautomatictriptransitionsobserveonly)
    - [6.3 DriverAutomaticTripTransitions:AllowedDriverIds](#63-driverautomatictriptransitionsalloweddriverids)
    - [6.4 AutomaticTrip:StopDwellSeconds](#64-automatictripstopdwellseconds)
    - [6.5 AutomaticTrip:StopSpeedKmh](#65-automatictripstopspeedkmh)
    - [6.6 AutomaticTrip:ZoneRadiusMeters](#66-automatictripzoneradiusmeters)
    - [6.7 AutomaticTrip:DropoffDepartureMeters](#67-automatictripdropoffdeparturemeters)
    - [6.8 AutomaticTrip:DepartureSpeedKmh](#68-automatictripdeparturespeedkmh)
    - [6.9 AutomaticTrip:PickupProgressPercent](#69-automatictrippickupprogresspercent)
    - [6.10 AutomaticTrip:CountdownSeconds](#610-automatictripcountdownseconds)
    - [6.11 AutomaticTrip:MaximumAccuracyMeters](#611-automatictripmaximumaccuracymeters)
  - [7. Payments](#7-payments)
    - [7.1 Payments:MobileMoneyConfirmationTimeoutSeconds](#71-paymentsmobilemoneyconfirmationtimeoutseconds)
    - [7.2 Payments:MethodReselectionTimeoutSeconds](#72-paymentsmethodreselectiontimeoutseconds)
    - [7.3 Payments:MobileMoneyFeeRate](#73-paymentsmobilemoneyfeerate)
    - [7.4 Payments:OverdrivePaymentSelectionTimeoutSeconds](#74-paymentsoverdrivepaymentselectiontimeoutseconds)
  - [8. Waiting Fee](#8-waiting-fee)
    - [8.1 WaitingFee:Enabled](#81-waitingfeeenabled)
    - [8.2 WaitingFee:FreeMinutes](#82-waitingfeefreeminutes)
    - [8.3 WaitingFee:Tier1MaxMinutes](#83-waitingfeetier1maxminutes)
    - [8.4 WaitingFee:Tier1Amount](#84-waitingfeetier1amount)
    - [8.5 WaitingFee:Tier2Amount](#85-waitingfeetier2amount)
  - [9. Platform, Matching and Maps](#9-platform-matching-and-maps)
    - [9.1 Platform:CommissionRate](#91-platformcommissionrate)
    - [9.2 Platform:CorporateRidePlatformCommissionRate](#92-platformcorporaterideplatformcommissionrate)
    - [9.3 DriverRatingWeight](#93-driverratingweight)
    - [9.4 DriverMatching:AutoAssign](#94-drivermatchingautoassign)
    - [9.5 GoogleMaps:MockMode](#95-googlemapsmockmode)
    - [9.6 Ecoride:MalawiGeofence:Enabled](#96-ecoridemalawigeofenceenabled)
  - [10. Rides and Corporate Driving](#10-rides-and-corporate-driving)
    - [10.1 OverDrivenDistanceMultiplier](#101-overdrivendistancemultiplier)
    - [10.2 CorporateDriverHub:OnTimePickupToleranceMinutes](#102-corporatedriverhubontimepickuptoleranceminutes)
  - [11. Promotions and Discounts](#11-promotions-and-discounts)
    - [11.1 SpecialRewards:RequireSecondApproval](#111-specialrewardsrequiresecondapproval)
  - [12. Wallet Withdrawals](#12-wallet-withdrawals)
    - [12.1 WalletWithdrawals:FeeRate](#121-walletwithdrawalsfeerate)
    - [12.2 WalletWithdrawals:MinimumAmountMwk](#122-walletwithdrawalsminimumamountmwk)
    - [12.3 WalletWithdrawals:MaximumAmountMwk](#123-walletwithdrawalsmaximumamountmwk)
  - [13. Disbursements](#13-disbursements)
    - [13.1 Disbursements:Enabled](#131-disbursementsenabled)
    - [13.2 Disbursements:AutomatedEnabled](#132-disbursementsautomatedenabled)
    - [13.3 Disbursements:DryRun](#133-disbursementsdryrun)
    - [13.4 Disbursements:Cadence](#134-disbursementscadence)
    - [13.5 Disbursements:SettlementDelayDays](#135-disbursementssettlementdelaydays)
    - [13.6 Disbursements:RunLocalTime](#136-disbursementsrunlocaltime)
    - [13.7 Disbursements:TimeZone](#137-disbursementstimezone)
    - [13.8 Disbursements:WeeklyRunDay](#138-disbursementsweeklyrunday)
    - [13.9 Disbursements:MinimumAmountMwk](#139-disbursementsminimumamountmwk)
    - [13.10 Disbursements:MaximumSingleAmountMwk](#1310-disbursementsmaximumsingleamountmwk)
    - [13.11 Disbursements:MaximumBatchAmountMwk](#1311-disbursementsmaximumbatchamountmwk)
    - [13.12 Disbursements:PayoutUnitMwk](#1312-disbursementspayoutunitmwk)
    - [13.13 Disbursements:MethodChangeCooldownHours](#1313-disbursementsmethodchangecooldownhours)
    - [13.14 Disbursements:MethodSwitchCooldownMinutes](#1314-disbursementsmethodswitchcooldownminutes)
    - [13.15 Disbursements:RequireFourEyesForManual](#1315-disbursementsrequirefoureyesformanual)
    - [13.16 Disbursements:MaxAttempts](#1316-disbursementsmaxattempts)
    - [13.17 Disbursements:ManualFileRetentionDays](#1317-disbursementsmanualfileretentiondays)
  - [14. Driver Auto-Rating](#14-driver-auto-rating)
    - [14.1 DriverAutoRating:Enabled](#141-driverautoratingenabled)
    - [14.2 DriverAutoRating:DryRun](#142-driverautoratingdryrun)
    - [14.3 DriverAutoRating:Cadence](#143-driverautoratingcadence)
    - [14.4 DriverAutoRating:RunLocalTime](#144-driverautoratingrunlocaltime)
    - [14.5 DriverAutoRating:TimeZone](#145-driverautoratingtimezone)
    - [14.6 DriverAutoRating:WeeklyRunDay](#146-driverautoratingweeklyrunday)
    - [14.7 DriverAutoRating:StartsAtUtc](#147-driverautoratingstartsatutc)
    - [14.8 DriverAutoRating:BatchSize](#148-driverautoratingbatchsize)
  - [15. Safety and Support](#15-safety-and-support)
    - [15.1 Safety:DistressPhoneNumber](#151-safetydistressphonenumber)
    - [15.2 Support:RiderEmail](#152-supportrideremail)
    - [15.3 Support:DriverEmail](#153-supportdriveremail)
    - [15.4 Support:DevelopmentEmail](#154-supportdevelopmentemail)
  - [16. Authentication, Registration and Operations](#16-authentication-registration-and-operations)
    - [16.1 Sms:MalawiPhoneNumberSmsRouter](#161-smsmalawiphonenumbersmsrouter)
    - [16.2 DriverRegistration:GeoLookupUrlTemplate](#162-driverregistrationgeolookupurltemplate)
    - [16.3 NotifyPrimaryAdminOperationsSms](#163-notifyprimaryadminoperationssms)
    - [16.4 NotifyPrimaryAdminOperations](#164-notifyprimaryadminoperations)
  - [17. Uploads and Vehicle Catalogue](#17-uploads-and-vehicle-catalogue)
    - [17.1 Uploads:ImageMaxSize](#171-uploadsimagemaxsize)
    - [17.2 VehicleCatalog:R2Bucket](#172-vehiclecatalogr2bucket)
    - [17.3 VehicleCatalog:R2Prefix](#173-vehiclecatalogr2prefix)
  - [18. Analytics](#18-analytics)
    - [18.1 Analytics:Exports:PersistenceMode](#181-analyticsexportspersistencemode)
    - [18.2 Analytics:Exports:RetentionHours](#182-analyticsexportsretentionhours)
    - [18.3 Analytics:Exports:MaxRows](#183-analyticsexportsmaxrows)
    - [18.4 Analytics:Exports:ConcurrentWorkers](#184-analyticsexportsconcurrentworkers)
    - [18.5 Analytics:Exports:TimeoutMinutes](#185-analyticsexportstimeoutminutes)
    - [18.6 Analytics:Exports:MaxAttempts](#186-analyticsexportsmaxattempts)
    - [18.7 Analytics:Queries:TimeoutSeconds](#187-analyticsqueriestimeoutseconds)
    - [18.8 Analytics:Graphs:MaxPerReport](#188-analyticsgraphsmaxperreport)
    - [18.9 Analytics:Graphs:MaxPoints](#189-analyticsgraphsmaxpoints)
  - [19. Driver Ranking](#19-driver-ranking)
    - [19.1 DriverRanking:MinimumCompletedTrips:Today](#191-driverrankingminimumcompletedtripstoday)
    - [19.2 DriverRanking:MinimumCompletedTrips:Week](#192-driverrankingminimumcompletedtripsweek)
    - [19.3 DriverRanking:MinimumCompletedTrips:Month](#193-driverrankingminimumcompletedtripsmonth)
    - [19.4 DriverRanking:MinimumCompletedTrips:AllTime](#194-driverrankingminimumcompletedtripsalltime)
    - [19.5 DriverRanking:MinimumCompletedTrips:Rolling30](#195-driverrankingminimumcompletedtripsrolling30)
  - [20. Keys outside the catalogue](#20-keys-outside-the-catalogue)
    - [20.1 Features:GroupRidesV1Enabled](#201-featuresgroupridesv1enabled)
    - [20.2 GroupRides:EnforceVehicleCapacity](#202-groupridesenforcevehiclecapacity)
    - [20.3 GroupRides:IntentExpiryMinutes](#203-groupridesintentexpiryminutes)
    - [20.4 Features:TrackingStateV2Enabled](#204-featurestrackingstatev2enabled)
    - [20.5 Features:FavoriteDriverCorporateTestPairs](#205-featuresfavoritedrivercorporatetestpairs)
    - [20.6 Sms:AfricasTalking:UsageTrackingStartedAtUtc](#206-smsafricastalkingusagetrackingstartedatutc)
    - [20.7 Finance:DriverPositionThresholdMwk](#207-financedriverpositionthresholdmwk)
    - [20.8 GoogleMaps:ProjectId and GoogleMaps:ApiKey](#208-googlemapsprojectid-and-googlemapsapikey)
  - [21. Known gaps](#21-known-gaps)
<!-- /toc -->

<div class="page-break"></div>

## 1. About this reference

### 1.1 Scope

The General Settings tab lists rows from the `system_configurations` table together with the keys the API knows about but has not stored yet. Each key belongs to a category, such as Dispatch or Payments. This document follows those categories. Section 20 covers keys that exist only in database migrations, and section 21 lists known gaps between the catalogue and the code.

Pricing rules, corporate billing, mobile money providers, the driver app version policy and Google Maps limits have their own tabs. Only the pricing rules tab has a separate reference.

### 1.2 How to read an entry

Each key has a short explanation and a facts line:

- **Type** is the data type the API validates against (`bool`, `int`, `decimal`, `string`, or a size unit for uploads).
- **Default** is the value used when no active database row exists and no deployment setting overrides it.
- **Range** gives the accepted values. Values outside the range are rejected on save or clamped when read, as stated.
- **Applies to** says who notices the change: Rider app, Driver app, Rider and driver apps, Admin portal, or Backend only for settings that change server behaviour without a direct on-screen effect.

### 1.3 Who can change what

Administrators can edit most keys. The following groups need a super administrator: `SpecialRewards:*`, `Disbursements:*`, `DriverAutoRating:*`, `CancellationPenalty:*`, every automatic trip key, and `Safety:DistressPhoneNumber`. The API enforces this on save, whatever the page shows.

## 2. How a value takes effect

### 2.1 Resolution order

When a service reads a key, the API checks three places in order:

1. An **active** row in `system_configurations`.
2. The deployment configuration (appsettings or an environment variable such as `Dispatch__FirstRoundMinutes`).
3. The default in code.

Turning a row **inactive** does not switch the feature off. It hands control back to the deployment value or the default. For an inactive or missing row, the page shows the effective value and where it came from. Rows are read once per API request, so one request never sees two different values for the same key.

Keys marked *appsettings* in the catalogue (`Platform:*`, `GoogleMaps:MockMode`, `Ecoride:MalawiGeofence:Enabled`, `DriverMatching:AutoAssign`) are deployment settings first. Where the entry says so, a database row is ignored.

### 2.2 Staged changes and confirmation

Edits on this tab are staged, not saved one by one. **Confirm changes** applies every staged configuration and pricing change in a single transaction. It writes an audit entry per change, broadcasts the update to other open admin sessions and can send a notification email. If any change fails validation, or someone else changed the same row after you loaded it, the API reports a conflict and rolls back the whole batch.

### 2.3 When apps pick up a change

Server-side behaviour changes on the next request that reads the key. The rider and driver apps read a public configuration payload (`GET /api/config/client`, plus `GET /api/config/dispatch` for dispatch timing) when they start or resume, so app-facing changes reach a phone at its next refresh. Several settings are copied onto a ride when it is created or when the driver arrives. Rides already in progress keep the copied value. Each entry notes when this applies.

### 2.4 Short Rides Champion

Admins can review the saved revision and staged terms in the **Short Rides Champion** category. Super admins can stage changes with the existing editor and **Confirm Changes** action. Activation requires a complete set of active database rows and a budget that covers every configured day. The advance notice preview does not send a driver message.

- `ShortRidesChampion:CountingCutoffLocalTime` is a required string in 24-hour `HH:mm` Central Africa Time (CAT). Counting opens at midnight on each labeled date and ends at the cutoff, exclusive. A `00:00` cutoff means the following midnight.
- `ShortRidesChampion:PaymentLocalTime` is a required string in the same format. The scheduled payment is the first occurrence at or after counting closes, including an equal time. A payment may fall on the following calendar date.

Both values must be set explicitly in System Configs. For example, a Wednesday cutoff of `22:00` and a payment time of `00:30` close Wednesday counting at 22:00 CAT and schedule payment for Thursday at 00:30 CAT.

<div class="page-break"></div>

## 3. Rider App

| Key | Applies to | Default |
| --- | --- | --- |
| `Features:FavoriteDriversEnabled` | Rider and driver apps | `true` |
| `Features:FavoriteDriverConsentRequired` | Rider app | `true` |
| `Features:RiderPhoneNumberHidingEnabled` | Rider app | `false` |
| `RideTypeChanges:Enabled` | Rider app | `false` |

### 3.1 `Features:FavoriteDriversEnabled`

Master switch for favorite drivers. When on, riders can save drivers as favorites, send consent requests, see their favorites' approximate location and book a preferred driver. When off, the feature is hidden in both apps and the favorite driver worker stops processing requests. Existing favorites are kept.

**Type** `bool` · **Default** `true` · **Applies to** Rider and driver apps

### 3.2 `Features:FavoriteDriverConsentRequired`

Controls whether a driver must approve before a rider can add them as a favorite. Turning it off activates any pending requests that are still eligible. Favorites that are already active stay active either way.

**Type** `bool` · **Default** `true` · **Applies to** Rider app (drivers stop receiving consent requests)

### 3.3 `Features:RiderPhoneNumberHidingEnabled`

Lets riders choose not to share their phone number with the driver. When it is turned off, phone sharing is forced and the API clears every rider's hiding preference, so turning it back on does not restore earlier choices.

**Type** `bool` · **Default** `false` · **Applies to** Rider app

### 3.4 `RideTypeChanges:Enabled`

Lets a rider switch between Fast, Luxury and Corporate while still waiting for a driver, after reviewing a fresh fare quote. The ride carries a `canChangeRideType` flag that the rider app reads. Older rider apps without the *Edit ride* menu ignore it. An active row overrides the `RideTypeChanges__Enabled` deployment setting.

**Type** `bool` · **Default** `false` · **Applies to** Rider app

## 4. Driver App

| Key | Applies to | Default |
| --- | --- | --- |
| `DriverPresence:OnlinePresenceType` | Driver app | `Persist` |
| `DriverPresence:OnlineDurationHours` | Driver app | `12` |
| `Drivers:RegistrationFeeAmountMwk` | Driver app | `5000` |
| `CurrentDriverAppVersion` | Admin portal, driver restrictions | `Not configured` |
| `MinimumDriverAppVersionAndroid` / `Ios` | Admin portal | `1.0.0.0` |
| `LatestDriverAppVersionAndroid` / `Ios` | Admin portal | `Not configured` |
| `EnforceMinimumDriverVersion` | Admin portal | `true` |
| `DriverVersionUpdateMessage` | Admin portal | standard update text |
| `DriverAppAndroidDownloadUrl` / `IosDownloadUrl` | Admin portal | ecoride.co.za download links |

### 4.1 `DriverPresence:OnlinePresenceType`

Sets how drivers go online and how long they stay online in the background.

- **Persist**: the driver goes online automatically when the app opens or resumes.
- **Normal**: the driver goes online manually and is set offline when the app has been in the background for the hours in `DriverPresence:OnlineDurationHours`.
- **Strict**: the driver goes online manually, is set offline after 2 hours idle in the background, and only online drivers receive offers. Strict also turns off secondary dispatch.

Drivers on an active ride are never taken offline. Normal and Strict need driver app 1.0.42+94 or later.

**Type** `string` · **Default** `Persist` · **Range** `Persist`, `Normal`, `Strict` · **Applies to** Driver app

### 4.2 `DriverPresence:OnlineDurationHours`

How long a driver stays available without any activity. In Persist, this counts in the foreground and the background. In Normal, it counts in the background, or when the app no longer reports; while the app is open and connected, the driver stays online. It does not apply to Strict, which keeps its own limit of 2 hours. The driver app receives it as an inactivity timeout in seconds. Changes apply at the next presence check and the next configuration refresh.

**Type** `int` · **Default** `12` · **Range** 1–168 hours · **Applies to** Driver app

### 4.3 `Drivers:RegistrationFeeAmountMwk`

The upfront fee a new driver pays to register, in MWK. The driver app shows it during onboarding and the payment service charges it.

**Type** `decimal` · **Default** `5000` · **Applies to** Driver app

### 4.4 `CurrentDriverAppVersion`

The current standard driver release. When the API restricts a driver for running an outdated app, it records this value as the required version. It also appears in the admin version-compliance views. It does not block a driver by itself.

**Type** `string` · **Default** `Not configured` · **Applies to** Admin portal; driver restriction records

### 4.5 `MinimumDriverAppVersionAndroid` and `MinimumDriverAppVersionIos`

Minimum driver app versions per platform, shown in the Driver App Version Policy tab. No server-side gate reads them today (see section 21).

**Type** `string` · **Default** `1.0.0.0` · **Applies to** Admin portal

### 4.6 `LatestDriverAppVersionAndroid` and `LatestDriverAppVersionIos`

The latest released driver build per platform. When not set, the version policy shows the current version instead. Display only.

**Type** `string` · **Default** `Not configured` · **Applies to** Admin portal

### 4.7 `EnforceMinimumDriverVersion`

Records whether the minimum version should be enforced strictly. The flag is stored and displayed, but no code path enforces it yet.

**Type** `bool` · **Default** `true` · **Applies to** Admin portal

### 4.8 `DriverVersionUpdateMessage`

The text meant for drivers on an outdated version. It is maintained through the version policy tab.

**Type** `string` · **Default** "Please update your Ecoride Driver App to continue accepting rides." · **Applies to** Admin portal

### 4.9 `DriverAppAndroidDownloadUrl` and `DriverAppIosDownloadUrl`

Download links for the Android and iOS driver apps, kept with the version policy.

**Type** `string` · **Default** `https://ecoride.co.za/download/driver/android` and `.../ios` · **Applies to** Admin portal

The nine version keys also accept older snake_case names, such as `min_driver_app_version_android`. Use the names above for new rows.

<div class="page-break"></div>

## 5. Dispatch

| Key | Applies to | Default |
| --- | --- | --- |
| `Dispatch:FirstRoundMinutes` | Backend only | `10` |
| `Dispatch:PreferredFirstRoundMinutes` | Backend only | `4` |
| `Dispatch:RetryRoundMinutes` | Backend only | `5` |
| `Dispatch:MaxRedispatches` | Backend only | `3` |
| `Dispatch:AutomaticRedispatchEnabled` | Backend only | `true` |
| `Dispatch:DriverDecisionTimeSeconds` | Rider and driver apps | `30` |
| `Dispatch:SecondaryDispatchEnabled` | Backend only | `false` |
| `Dispatch:SecondaryDispatchLocationMaxAgeMinutes` | Backend only | `360` |
| `AcceptanceThreshold` | Not used | `0.7` |

Dispatch works in rounds. The first round searches for a driver for `FirstRoundMinutes`. Each redispatch round lasts `RetryRoundMinutes`, up to `MaxRedispatches` retries. Riders see the result as search progress and, at the end, a cancellation.

### 5.1 `Dispatch:FirstRoundMinutes`

Length of the initial search for a driver. An active row overrides `Dispatch__FirstRoundMinutes`.

**Type** `int` · **Default** `10` · **Range** 1–20 minutes · **Applies to** Backend only (riders notice longer or shorter searches)

### 5.2 `Dispatch:PreferredFirstRoundMinutes`

When the rider picked a specific driver, either a favorite or a company choice, only that driver is offered the ride during the first round, for this many minutes. Later rounds use the normal redispatch length and go to other drivers.

**Type** `int` · **Default** `4` · **Range** 1–20 minutes · **Applies to** Backend only

### 5.3 `Dispatch:RetryRoundMinutes`

Length of each redispatch round after the first.

**Type** `int` · **Default** `5` · **Range** 1–20 minutes · **Applies to** Backend only

### 5.4 `Dispatch:MaxRedispatches`

Number of retries after the first search. The default of 3 gives four rounds in total. Retries started by the rider and automatic retries share this limit.

**Type** `int` · **Default** `3` · **Range** 0–3 · **Applies to** Backend only

### 5.5 `Dispatch:AutomaticRedispatchEnabled`

When on, an unanswered search starts the next round automatically and the ride is cancelled cleanly after the final round. When off, the rider has to retry.

**Type** `bool` · **Default** `true` · **Applies to** Backend only

### 5.6 `Dispatch:DriverDecisionTimeSeconds`

How long each driver has to accept or decline an offer. The driver app shows it as the offer countdown. The rider app uses it, through `/api/config/dispatch`, to estimate waiting time. Applies to new offers only.

**Type** `int` · **Default** `30` · **Range** 5–120 seconds · **Applies to** Rider and driver apps

### 5.7 `Dispatch:SecondaryDispatchEnabled`

When every eligible online driver has been tried, dispatch offers the ride one at a time to nearby offline drivers whose last known location is recent. It has no effect while the presence type is Strict.

**Type** `bool` · **Default** `false` · **Applies to** Backend only (offline drivers may receive offers)

### 5.8 `Dispatch:SecondaryDispatchLocationMaxAgeMinutes`

The oldest last-known location that secondary dispatch will trust for an offline driver. Values outside the range are clamped when read.

**Type** `int` · **Default** `360` · **Range** 15–1440 minutes · **Applies to** Backend only

### 5.9 `AcceptanceThreshold`

Described as a minimum acceptance rate for dispatch scoring, but no code reads it. Changing it has no effect (see section 21).

**Type** `decimal` · **Default** `0.7` · **Applies to** Not used

## 6. Automatic Trips

Automatic trips let the driver app move a ride to *picked up* and *completed* from GPS evidence, after a short countdown the driver can cancel. The feature is a pilot. Every key in this section needs a super administrator. Distance and speed values are sent to the driver app as the `driverAutomaticTripPolicy`.

| Key | Applies to | Default |
| --- | --- | --- |
| `Features:DriverAutomaticTripTransitionsEnabled` | Driver app | `false` |
| `Features:DriverAutomaticTripTransitionsObserveOnly` | Driver app | `true` |
| `DriverAutomaticTripTransitions:AllowedDriverIds` | Backend only | blank |
| `AutomaticTrip:StopDwellSeconds` | Driver app | `30` |
| `AutomaticTrip:StopSpeedKmh` | Driver app | `5` |
| `AutomaticTrip:ZoneRadiusMeters` | Driver app | `100` |
| `AutomaticTrip:DropoffDepartureMeters` | Driver app | `200` |
| `AutomaticTrip:DepartureSpeedKmh` | Driver app | `20` |
| `AutomaticTrip:PickupProgressPercent` | Driver app | `50` |
| `AutomaticTrip:CountdownSeconds` | Driver app | `15` |
| `AutomaticTrip:MaximumAccuracyMeters` | Driver app | `10` |

### 6.1 `Features:DriverAutomaticTripTransitionsEnabled`

Pilot switch. Only drivers on the pilot list take part. Turning it off cancels pending automatic work, and drivers carry on manually.

**Type** `bool` · **Default** `false` · **Applies to** Driver app

### 6.2 `Features:DriverAutomaticTripTransitionsObserveOnly`

When `true`, the driver app records evidence but never shows a countdown or changes the trip. Set it to `false` only after reviewing the evidence from observed pilot rides.

**Type** `bool` · **Default** `true` · **Applies to** Driver app

### 6.3 `DriverAutomaticTripTransitions:AllowedDriverIds`

Comma-separated driver IDs in the pilot, up to 200. When blank, the deployment list is used, if one is set.

**Type** `string` · **Default** blank · **Range** up to 200 IDs · **Applies to** Backend only

### 6.4 `AutomaticTrip:StopDwellSeconds`

How long the vehicle must stay slow inside the pickup or destination zone before a departure can count.

**Type** `int` · **Default** `30` · **Range** 10–120 seconds · **Applies to** Driver app

### 6.5 `AutomaticTrip:StopSpeedKmh`

A GPS fix counts as stopped below this speed, allowing for the reported speed uncertainty.

**Type** `decimal` · **Default** `5` · **Range** 1–15 km/h · **Applies to** Driver app

### 6.6 `AutomaticTrip:ZoneRadiusMeters`

Distance from the pickup or destination point that counts as being there. Pickup and destination must be more than two radii plus 20 m apart, or the ride is not eligible.

**Type** `int` · **Default** `100` · **Range** 30–300 metres · **Applies to** Driver app

### 6.7 `AutomaticTrip:DropoffDepartureMeters`

Distance driven away from the destination stop that confirms the drop-off.

**Type** `int` · **Default** `200` · **Range** 50–1000 metres · **Applies to** Driver app

### 6.8 `AutomaticTrip:DepartureSpeedKmh`

Speed that confirms the trip is under way after pickup. It must be higher than the stopped speed, and the API rejects a pair that breaks this rule.

**Type** `decimal` · **Default** `20` · **Range** 5–60 km/h · **Applies to** Driver app

### 6.9 `AutomaticTrip:PickupProgressPercent`

Share of the original route the vehicle must cover before an automatic pickup is confirmed.

**Type** `int` · **Default** `50` · **Range** 10–90 % · **Applies to** Driver app

### 6.10 `AutomaticTrip:CountdownSeconds`

Length of the countdown the driver sees before an automatic transition is committed. The driver can cancel during the countdown.

**Type** `int` · **Default** `15` · **Range** 5–45 seconds · **Applies to** Driver app

### 6.11 `AutomaticTrip:MaximumAccuracyMeters`

GPS fixes less accurate than this are ignored as evidence.

**Type** `int` · **Default** `10` · **Range** 5–50 metres · **Applies to** Driver app

<div class="page-break"></div>

## 7. Payments

| Key | Applies to | Default |
| --- | --- | --- |
| `Payments:MobileMoneyConfirmationTimeoutSeconds` | Rider app | `150` |
| `Payments:MethodReselectionTimeoutSeconds` | Rider app | `30` |
| `Payments:MobileMoneyFeeRate` | Rider and driver apps | `0.05` |
| `Payments:OverdrivePaymentSelectionTimeoutSeconds` | Rider app | `15` |

### 7.1 `Payments:MobileMoneyConfirmationTimeoutSeconds`

How long the API waits for a mobile money payment to be confirmed before it starts recovery. The rider app shows the countdown from the ride's payment state. Applies to new payment attempts.

**Type** `int` · **Default** `150` · **Range** 1–3600 seconds · **Applies to** Rider app

### 7.2 `Payments:MethodReselectionTimeoutSeconds`

After a ride payment fails, the time the rider has to choose another provider before the ride falls back to wallet or cash. Applies to new countdowns.

**Type** `int` · **Default** `30` · **Range** 1–300 seconds · **Applies to** Rider app

### 7.3 `Payments:MobileMoneyFeeRate`

Channel fee added to mobile money fares, as a fraction: `0.05` means 5%. The rate is frozen on the ride when it is priced, so booked rides keep their rate. Riders see it as `paymentChannelFee` in the estimate, and drivers see it in the fare breakdown.

**Type** `decimal` · **Default** `0.05` · **Range** 0–0.25 · **Applies to** Rider and driver apps

### 7.4 `Payments:OverdrivePaymentSelectionTimeoutSeconds`

When the extra charge for an over-driven ride fails, the time the rider has to pick another payment method. Changes take effect without an app update.

**Type** `int` · **Default** `15` · **Range** 1–300 seconds · **Applies to** Rider app

## 8. Waiting Fee

The waiting fee is a flat charge, not a per-minute rate. The policy is copied onto the ride when the driver arrives at pickup, so changes affect later arrivals only. Both apps show the waiting timer from the ride's `waiting` block, and older apps without the timer show nothing.

| Key | Applies to | Default |
| --- | --- | --- |
| `WaitingFee:Enabled` | Rider and driver apps | `false` |
| `WaitingFee:FreeMinutes` | Rider and driver apps | `5` |
| `WaitingFee:Tier1MaxMinutes` | Rider and driver apps | `15` |
| `WaitingFee:Tier1Amount` | Rider and driver apps | `2500` |
| `WaitingFee:Tier2Amount` | Rider and driver apps | `5000` |

### 8.1 `WaitingFee:Enabled`

Turns waiting fees on or off for new arrivals at pickup.

**Type** `bool` · **Default** `false` · **Applies to** Rider and driver apps

### 8.2 `WaitingFee:FreeMinutes`

Free waiting time after the driver arrives. The rider is notified when it runs out.

**Type** `int` · **Default** `5` · **Range** 1–30 minutes · **Applies to** Rider and driver apps

### 8.3 `WaitingFee:Tier1MaxMinutes`

How many minutes after the free period are charged at the first tier. After that the second tier applies.

**Type** `int` · **Default** `15` · **Range** 1–120 minutes · **Applies to** Rider and driver apps

### 8.4 `WaitingFee:Tier1Amount`

Flat fee in MWK charged once the free period ends. It is added to the fare, and commission applies to it.

**Type** `decimal` · **Default** `2500` · **Applies to** Rider and driver apps

### 8.5 `WaitingFee:Tier2Amount`

Flat fee in MWK once the first tier runs out. It is also the cap on the waiting fee. It must not be lower than the first tier amount, and the API rejects a pair that breaks this rule.

**Type** `decimal` · **Default** `5000` · **Applies to** Rider and driver apps

<div class="page-break"></div>

## 9. Platform, Matching and Maps

| Key | Layer | Applies to | Default |
| --- | --- | --- | --- |
| `Platform:CommissionRate` | appsettings | Driver app | `0.20` |
| `Platform:CorporateRidePlatformCommissionRate` | appsettings | Driver app | `0.05` (see 9.2) |
| `DriverRatingWeight` | database | Not used | `0.8` |
| `DriverMatching:AutoAssign` | appsettings | Not used | `false` |
| `GoogleMaps:MockMode` | appsettings | Backend only | `false` |
| `Ecoride:MalawiGeofence:Enabled` | appsettings | Backend only | `true` |

### 9.1 `Platform:CommissionRate`

Ecoride's share of a standard ride fare, as a fraction. Driver earnings are `fare × (1 − rate)`. The driver app shows the result as estimated earnings on offers and as earnings after the trip. Finance and fleet reports use the same rate. A database row overrides the deployment value.

**Type** `decimal` · **Default** `0.20` · **Range** 0–1 · **Applies to** Driver app

### 9.2 `Platform:CorporateRidePlatformCommissionRate`

Ecoride's share of a corporate ride fare. The catalogue shows a default of `0.05`, but the code falls back to `0.10`. Neither a database row nor a deployment value is set by default, so the live rate is `0.10` until someone saves a row (see section 21). Corporate rides driven under a fleet show zero driver earnings on the offer, because the fleet settles them.

**Type** `decimal` · **Default** `0.05` in the catalogue, `0.10` in effect · **Applies to** Driver app

### 9.3 `DriverRatingWeight`

Described as a weight for recent trips in driver ratings. No code reads it.

**Type** `decimal` · **Default** `0.8` · **Applies to** Not used

### 9.4 `DriverMatching:AutoAssign`

Described as allowing rides to be assigned without the driver accepting. No code reads it, and dispatch always waits for acceptance.

**Type** `bool` · **Default** `false` · **Applies to** Not used

### 9.5 `GoogleMaps:MockMode`

Returns mock routes and places instead of calling Google Maps. It is for test environments only. The API reads it from deployment configuration only, so a database row has no effect.

**Type** `bool` · **Default** `false` · **Applies to** Backend only

### 9.6 `Ecoride:MalawiGeofence:Enabled`

Applies the Malawi geofence rules to map and ride operations. It is read from deployment configuration only, so a database row has no effect.

**Type** `bool` · **Default** `true` · **Applies to** Backend only

## 10. Rides and Corporate Driving

### 10.1 `OverDrivenDistanceMultiplier`

A ride is treated as over-driven when the distance actually driven is more than the estimated distance times this multiplier. Over-driven rides go through extra-fare handling, and the admin completion fare lock uses the same threshold. The rider pays any extra amount, settled through the overdrive payment flow.

**Type** `decimal` · **Default** `1.1` · **Applies to** Backend only (affects the rider's final fare)

### 10.2 `CorporateDriverHub:OnTimePickupToleranceMinutes`

Minutes after a scheduled corporate pickup time that still count as on time in the corporate driver hub metrics.

**Type** `int` · **Default** `5` · **Applies to** Backend only (corporate driver hub reporting)

## 11. Promotions and Discounts

### 11.1 `SpecialRewards:RequireSecondApproval`

When on, a new special reward with several awards needs a second super administrator after the issuing administrator's OTP. Reviews already authorised keep the approval rule they were created with. Super administrator only.

**Type** `bool` · **Default** `false` · **Applies to** Admin portal

## 12. Wallet Withdrawals

These keys control withdrawals from the rider wallet. Riders see the quote, limits and fee in the wallet withdrawal screen.

### 12.1 `WalletWithdrawals:FeeRate`

Fee Ecoride keeps on each withdrawal, as a fraction: `0.05` means 5%. Values are clamped to 0–0.99 when read.

**Type** `decimal` · **Default** `0.05` · **Range** 0–0.99 · **Applies to** Rider app

### 12.2 `WalletWithdrawals:MinimumAmountMwk`

Smallest gross withdrawal, before the fee.

**Type** `decimal` · **Default** `1000` · **Applies to** Rider app

### 12.3 `WalletWithdrawals:MaximumAmountMwk`

Largest gross withdrawal, before the fee.

**Type** `decimal` · **Default** `500000` · **Applies to** Rider app

<div class="page-break"></div>

## 13. Disbursements

Disbursements are driver payouts. Every key here needs a super administrator. Amounts are in MWK.

| Key | Applies to | Default |
| --- | --- | --- |
| `Disbursements:Enabled` | Driver app | `true` |
| `Disbursements:AutomatedEnabled` | Backend only | `false` |
| `Disbursements:DryRun` | Backend only | `true` |
| `Disbursements:Cadence` | Backend only | `daily` |
| `Disbursements:SettlementDelayDays` | Backend only | `2` |
| `Disbursements:RunLocalTime` | Backend only | `19:00` |
| `Disbursements:TimeZone` | Backend only | `Africa/Blantyre` |
| `Disbursements:WeeklyRunDay` | Backend only | `Friday` |
| `Disbursements:MinimumAmountMwk` | Backend only | `100` |
| `Disbursements:MaximumSingleAmountMwk` | Backend only | `500000` |
| `Disbursements:MaximumBatchAmountMwk` | Backend only | `5000000` |
| `Disbursements:PayoutUnitMwk` | Backend only | `1` |
| `Disbursements:MethodChangeCooldownHours` | Driver app | `24` |
| `Disbursements:MethodSwitchCooldownMinutes` | Driver app | `0` |
| `Disbursements:RequireFourEyesForManual` | Admin portal | `true` |
| `Disbursements:MaxAttempts` | Backend only | `3` |
| `Disbursements:ManualFileRetentionDays` | Backend only | `90` |

### 13.1 `Disbursements:Enabled`

Master switch for driver payouts. When off, the API stops exposing payout features to drivers and no payouts run.

**Type** `bool` · **Default** `true` · **Applies to** Driver app

### 13.2 `Disbursements:AutomatedEnabled`

Allows the scheduler to submit payouts to the provider. When off, payouts are manual only.

**Type** `bool` · **Default** `false` · **Applies to** Backend only

### 13.3 `Disbursements:DryRun`

Builds payout candidates without submitting anything to the provider. Use it to check a schedule before going live.

**Type** `bool` · **Default** `true` · **Applies to** Backend only

### 13.4 `Disbursements:Cadence`

How often scheduled payouts run. With `instant`, a ride becomes eligible one minute after completion.

**Type** `string` · **Default** `daily` · **Range** `daily`, `weekly`, `hourly`, `instant` · **Applies to** Backend only

### 13.5 `Disbursements:SettlementDelayDays`

Days earnings wait before they can be paid out, counted in business windows. It is treated as 0 when the cadence is `instant`.

**Type** `int` · **Default** `2` · **Applies to** Backend only

### 13.6 `Disbursements:RunLocalTime`

Local time of the daily or weekly payout run, as `HH:mm`.

**Type** `string` · **Default** `19:00` · **Applies to** Backend only

### 13.7 `Disbursements:TimeZone`

IANA time zone for payout windows.

**Type** `string` · **Default** `Africa/Blantyre` · **Applies to** Backend only

### 13.8 `Disbursements:WeeklyRunDay`

Day of the run when the cadence is `weekly`.

**Type** `string` · **Default** `Friday` · **Applies to** Backend only

### 13.9 `Disbursements:MinimumAmountMwk`

Smallest balance that qualifies for a payout.

**Type** `decimal` · **Default** `100` · **Applies to** Backend only

### 13.10 `Disbursements:MaximumSingleAmountMwk`

Cap on one driver's automated payout.

**Type** `decimal` · **Default** `500000` · **Applies to** Backend only

### 13.11 `Disbursements:MaximumBatchAmountMwk`

Cap on the total of one automated payout batch.

**Type** `decimal` · **Default** `5000000` · **Applies to** Backend only

### 13.12 `Disbursements:PayoutUnitMwk`

Payout amounts are rounded down to a multiple of this value.

**Type** `decimal` · **Default** `1` · **Applies to** Backend only

### 13.13 `Disbursements:MethodChangeCooldownHours`

Security hold on payouts after a driver adds, edits or removes payout details. `0` disables it. Choosing an existing method does not start a hold. Manual admin payouts bypass this hold only.

**Type** `int` · **Default** `24` · **Applies to** Driver app (payouts held after detail changes)

### 13.14 `Disbursements:MethodSwitchCooldownMinutes`

Minimum wait between changes to the default payout method. `0` allows immediate switching. It does not hold payouts.

**Type** `int` · **Default** `0` · **Range** 0–10080 minutes · **Applies to** Driver app

### 13.15 `Disbursements:RequireFourEyesForManual`

Requires a second administrator to approve a manual payout.

**Type** `bool` · **Default** `true` · **Applies to** Admin portal

### 13.16 `Disbursements:MaxAttempts`

Maximum provider attempts for one payout. Clamped to 1–10 when read.

**Type** `int` · **Default** `3` · **Range** 1–10 · **Applies to** Backend only

### 13.17 `Disbursements:ManualFileRetentionDays`

Days to keep the encrypted raw files from manual disbursement imports.

**Type** `int` · **Default** `90` · **Applies to** Backend only

## 14. Driver Auto-Rating

A scheduled job gives a five-star rating to completed rides that the rider never rated. Every key here needs a super administrator. Drivers see the result in their rating, not the settings.

### 14.1 `DriverAutoRating:Enabled`

Turns the scheduled awards on or off.

**Type** `bool` · **Default** `true` · **Applies to** Backend only

### 14.2 `DriverAutoRating:DryRun`

Shows the rating effect per driver without saving any awards.

**Type** `bool` · **Default** `false` · **Applies to** Backend only

### 14.3 `DriverAutoRating:Cadence`

How often the job runs.

**Type** `string` · **Default** `daily` · **Range** `hourly`, `daily`, `weekly` · **Applies to** Backend only

### 14.4 `DriverAutoRating:RunLocalTime`

Run boundary as `HH:mm`. With an hourly cadence only the minutes are used.

**Type** `string` · **Default** `19:00` · **Applies to** Backend only

### 14.5 `DriverAutoRating:TimeZone`

Time zone for the schedule.

**Type** `string` · **Default** `Africa/Blantyre` · **Applies to** Backend only

### 14.6 `DriverAutoRating:WeeklyRunDay`

Day of the run when the cadence is `weekly`.

**Type** `string` · **Default** `Friday` · **Applies to** Backend only

### 14.7 `DriverAutoRating:StartsAtUtc`

ISO timestamp with offset. Rides completed before it are never auto-rated. Migration 184 set it once, and earlier rides need a separate backfill.

**Type** `string` · **Default** set by migration 184 · **Applies to** Backend only

### 14.8 `DriverAutoRating:BatchSize`

Maximum awards per scheduler run.

**Type** `int` · **Default** `500` · **Range** 1–5000 · **Applies to** Backend only

<div class="page-break"></div>

## 15. Safety and Support

These values reach the apps through the public client configuration.

### 15.1 `Safety:DistressPhoneNumber`

Number dialled by the SOS control in both apps. Use international format. Super administrator only.

**Type** `string` · **Default** `+265893236026` · **Applies to** Rider and driver apps

### 15.2 `Support:RiderEmail`

Support address shown to riders and used for rider support reports.

**Type** `string` · **Default** `support@ecoridemw.com` · **Applies to** Rider app

### 15.3 `Support:DriverEmail`

Support address shown to drivers and used for driver support reports.

**Type** `string` · **Default** `support@ecoridemw.com` · **Applies to** Driver app

### 15.4 `Support:DevelopmentEmail`

Address for app functionality and technical issue reports from either app.

**Type** `string` · **Default** `devs@ecoridemw.com` · **Applies to** Rider and driver apps

## 16. Authentication, Registration and Operations

### 16.1 `Sms:MalawiPhoneNumberSmsRouter`

Provider used to send verification codes to +265 numbers: Africa's Talking or Twilio Verify. Codes already sent keep their original provider. Twilio needs the Verify service configured on the API. Other SMS messages are not affected.

**Type** `string` · **Default** `Africa's Talking` · **Range** Africa's Talking, Twilio Verify · **Applies to** Rider and driver apps (sign-in and phone verification)

The **SMS Providers** tab replaces this setting. It sets the first provider and the fallback for sign-up codes per country, and it shows whether each provider works. All administrators see the tab; only super administrators change it. Africa's Talking can be chosen for a country only after both boxes are ticked: it has confirmed the country for our account, and a real code has arrived there. **None: send no codes** stops codes to a country, so people with such a number cannot sign up or sign in by SMS; it is not offered for Malawi. With the tab, this setting is not in the General Settings list. An API version without this feature has no tab, and this setting stays in the list.

### 16.2 `DriverRegistration:GeoLookupUrlTemplate`

Optional HTTPS endpoint that turns a registration IP address into a city and country code. The URL must contain `{ip}`. The lookup times out after two seconds. When blank, only the request IP is kept.

**Type** `string` · **Default** blank · **Applies to** Backend only

### 16.3 `NotifyPrimaryAdminOperationsSms`

Phone numbers in international format, comma-separated (up to 10), that receive an immediate SMS for driver safety pings. Blank or inactive turns SMS alerts off. Email alerts still go to the address list in 16.4.

**Type** `string` · **Default** blank · **Range** up to 10 numbers · **Applies to** Backend only

### 16.4 `NotifyPrimaryAdminOperations`

Email addresses, comma-separated (up to 20), for operations alerts and reports: new approval requests, new criticality cases, and the driver, hotspot and pending-approval snapshots sent at 08:00 and 12:00 Africa/Blantyre. Blank or inactive stops delivery.

**Type** `string` · **Default** blank · **Range** up to 20 addresses · **Applies to** Backend only

## 17. Uploads and Vehicle Catalogue

### 17.1 `Uploads:ImageMaxSize`

Largest processed image accepted for profile photos, licences, COF and insurance documents. The unit (kB, MB or GB, in powers of 1024) is set in the *Data Type* field. The driver app reads it as `imageUploadMaxBytes` and checks files before upload. The rider app does not read it, but the server still enforces it. HTTP request size limits are separate.

**Type** size (`kB`, `MB`, `GB`) · **Default** `2` MB · **Applies to** Driver app; server-side for riders

### 17.2 `VehicleCatalog:R2Bucket`

Optional bucket for the car asset catalogue import. When blank, the profile storage bucket is used.

**Type** `string` · **Default** blank · **Applies to** Backend only

### 17.3 `VehicleCatalog:R2Prefix`

Folder in the bucket that holds the catalogue JSON files. It must end in `/`. It is a folder prefix, not a URL or a file name.

**Type** `string` · **Default** `vehicle-catalog/` · **Applies to** Backend only

## 18. Analytics

These keys control report exports in the Analytics Hub. All exports are stored in private object storage.

### 18.1 `Analytics:Exports:PersistenceMode`

`expiring` deletes exports after the retention period. `permanent` keeps them. The change applies to existing exports that have not expired yet, so switching back to `expiring` can expire older exports straight away.

**Type** `string` · **Default** `expiring` · **Range** `expiring`, `permanent` · **Applies to** Admin portal

### 18.2 `Analytics:Exports:RetentionHours`

Hours an export is kept after it finishes, in expiring mode. Expired exports cannot be recovered.

**Type** `int` · **Default** `24` · **Applies to** Admin portal

### 18.3 `Analytics:Exports:MaxRows`

Row limit per export file. Larger reports fail with a clear message, and the scope has to be narrowed.

**Type** `int` · **Default** `1000000` · **Range** 1–1,000,000 · **Applies to** Admin portal

### 18.4 `Analytics:Exports:ConcurrentWorkers`

Exports generated in parallel across all API workers. Applies when workers next pick up jobs.

**Type** `int` · **Default** `2` · **Range** 1–16 · **Applies to** Backend only

### 18.5 `Analytics:Exports:TimeoutMinutes`

Time limit for one export generation attempt.

**Type** `int` · **Default** `30` · **Range** 1–1440 minutes · **Applies to** Backend only

### 18.6 `Analytics:Exports:MaxAttempts`

Generation attempts per export, including recovery after an interruption. Invalid report definitions are not retried.

**Type** `int` · **Default** `3` · **Range** 1–10 · **Applies to** Backend only

### 18.7 `Analytics:Queries:TimeoutSeconds`

Time limit for each analytics database command.

**Type** `int` · **Default** `60` · **Range** 1–600 seconds · **Applies to** Admin portal

### 18.8 `Analytics:Graphs:MaxPerReport`

Graphs allowed in one shared report.

**Type** `int` · **Default** `12` · **Range** 1–48 · **Applies to** Admin portal

### 18.9 `Analytics:Graphs:MaxPoints`

Grouped rows allowed per graph. When a graph would exceed it, choose a coarser grouping. Values are never silently cut off.

**Type** `int` · **Default** `1000` · **Range** 1–10,000 · **Applies to** Admin portal

## 19. Driver Ranking

Drivers are ranked by a score that combines earnings per trip, rating, cancellations, offer acceptance, on-time pickups and time driven while online. Rankings refresh every 15 minutes. These keys set how many completed trips a driver needs in each period before they are ranked. Below the threshold the driver shows as "not enough data" and is left out of the Drivers page leaderboard.

Enough trips is not the only condition. A driver also needs a rating, acceptance data, on-time pickup data and online-time data to receive a score, and at least two drivers must qualify before percentiles can be worked out.

| Key | Applies to | Default |
| --- | --- | --- |
| `DriverRanking:MinimumCompletedTrips:Today` | Admin portal | `3` |
| `DriverRanking:MinimumCompletedTrips:Week` | Admin portal | `3` |
| `DriverRanking:MinimumCompletedTrips:Month` | Admin portal | `3` |
| `DriverRanking:MinimumCompletedTrips:AllTime` | Admin portal | `3` |
| `DriverRanking:MinimumCompletedTrips:Rolling30` | Driver app | `3` |

### 19.1 `DriverRanking:MinimumCompletedTrips:Today`

Completed trips a driver needs since midnight, Malawi time, to appear in the Today leaderboard.

**Type** `int` · **Default** `3` · **Range** 1–1000 · **Applies to** Admin portal

### 19.2 `DriverRanking:MinimumCompletedTrips:Week`

Completed trips needed since Monday, Malawi time, for the This week leaderboard.

**Type** `int` · **Default** `3` · **Range** 1–1000 · **Applies to** Admin portal

### 19.3 `DriverRanking:MinimumCompletedTrips:Month`

Completed trips needed in the current calendar month for the This month leaderboard.

**Type** `int` · **Default** `3` · **Range** 1–1000 · **Applies to** Admin portal

### 19.4 `DriverRanking:MinimumCompletedTrips:AllTime`

Completed trips needed since the driver joined for the All time leaderboard.

**Type** `int` · **Default** `3` · **Range** 1–1000 · **Applies to** Admin portal

### 19.5 `DriverRanking:MinimumCompletedTrips:Rolling30`

Completed trips needed in the last 30 days for the rank shown to drivers in the driver app and on the admin driver profile.

**Type** `int` · **Default** `3` · **Range** 1–1000 · **Applies to** Driver app

<div class="page-break"></div>

## 20. Keys outside the catalogue

Database migrations created these rows, or code reads them, but the catalogue does not list them. They still appear on the General Settings tab once a row exists.

### 20.1 `Features:GroupRidesV1Enabled`

Switch for group rides, where one booking covers several riders.

**Type** `boolean` · **Default** `true` (migration 141) · **Applies to** Rider and driver apps

### 20.2 `GroupRides:EnforceVehicleCapacity`

When on, rides are not offered to vehicles with fewer seats than the party size.

**Type** `boolean` · **Default** `false` (migration 141) · **Applies to** Rider and driver apps

### 20.3 `GroupRides:IntentExpiryMinutes`

How long a group booking intent stays open before it expires.

**Type** `integer` · **Default** `60` (migration 141) · **Applies to** Backend only (rider group booking flow)

### 20.4 `Features:TrackingStateV2Enabled`

Switches live trip tracking to the second version of the tracking snapshot. No migration seeds it, so the code default applies until a row is created. The rider app reads it; the driver app does not.

**Type** `bool` · **Default** `true` · **Applies to** Rider app

### 20.5 `Features:FavoriteDriverCorporateTestPairs`

Test-only list of corporate rider and driver pairs allowed to use favorites. Leave blank in production.

**Type** `string` · **Default** blank (migration 213) · **Applies to** Backend only

### 20.6 `Sms:AfricasTalking:UsageTrackingStartedAtUtc`

Records when SMS usage tracking started. It is audit metadata. Do not edit it.

**Type** `string` · **Default** set by migration 188 · **Applies to** Admin portal

### 20.7 `Finance:DriverPositionThresholdMwk`

Balance above which a driver counts as "owed" in finance views. Some finance endpoints read it from deployment configuration only, so a database row may not change every view.

**Type** `decimal` · **Default** `100` · **Applies to** Admin portal

### 20.8 `GoogleMaps:ProjectId` and `GoogleMaps:ApiKey`

Optional rows used by Google Maps quota monitoring on the Maps Limits tab. Treat the API key as a secret.

**Type** `string` · **Default** none · **Applies to** Admin portal

## 21. Known gaps

These items describe the code on the date of this document. Check here first when a change has no visible effect.

| Item | What happens today | Suggested action |
| --- | --- | --- |
| `AcceptanceThreshold`, `DriverRatingWeight`, `DriverMatching:AutoAssign` | No code reads them. Changing them does nothing. | Remove from the catalogue, or implement them. |
| `Platform:CorporateRidePlatformCommissionRate` | Catalogue default `0.05`, code fallback `0.10`. Without a row the live rate is `0.10`. | Save an explicit row with the intended rate. |
| Driver version keys (minimum, latest, enforce, message, download links) | Stored and shown in the admin portal only. No server or app gate uses them. | Treat as records until a gate ships. |
| Data type spelling | Migration 141 uses `boolean` and `integer`, everything else uses `bool` and `int`. Some validators require the exact short form. | Use `bool`, `int` and `decimal` for new rows. |
| Client configuration fields | `mobileMoneyConfirmationTimeoutSeconds`, `methodReselectionTimeoutSeconds`, `driverPresenceBackgroundTimeoutSeconds` and `driverDeviceReadinessLifetimeSeconds` are sent but neither app reads them. The payment countdowns reach the rider through the ride payload instead. | None needed for operations. |
| `GoogleMaps:MockMode`, `Ecoride:MalawiGeofence:Enabled` | Read from deployment configuration only. A database row is ignored. | Change them in the deployment, not on this page. |
