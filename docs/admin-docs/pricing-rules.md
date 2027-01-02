# Ecoride Pricing Rules Reference

<table class="doc-meta">
<tr><td>Document</td><td>Pricing Rules reference (System Configurations, Pricing Rules tab)</td></tr>
<tr><td>Version</td><td>1.0</td></tr>
<tr><td>Date</td><td>03-11-2026</td></tr>
<tr><td>Audience</td><td>Ecoride administrators and super administrators</td></tr>
<tr><td>Classification</td><td>Internal: administrators only</td></tr>
<tr><td>Source of truth</td><td>Ecoride API pricing service and the <code>pricing_rules</code> table</td></tr>
</table>

This reference explains how the Pricing Rules tab turns a trip's distance and duration into the fare a rider pays and the earnings a driver sees. It covers each field on a rule, how the API chooses the rule for a ride, the calculation itself, and how to change prices safely. All amounts are in Malawi kwacha (MWK).

## Contents

<!-- toc -->
- [Ecoride Pricing Rules Reference](#ecoride-pricing-rules-reference)
  - [1. About this reference](#1-about-this-reference)
    - [1.1 Scope](#11-scope)
    - [1.2 Who sees the result](#12-who-sees-the-result)
  - [2. Pricing rule fields](#2-pricing-rule-fields)
    - [2.1 Ride type](#21-ride-type)
    - [2.2 Base fare](#22-base-fare)
    - [2.3 Per-kilometre rate](#23-per-kilometre-rate)
    - [2.4 Per-minute rate](#24-per-minute-rate)
    - [2.5 Minimum fare](#25-minimum-fare)
    - [2.6 Surge multiplier](#26-surge-multiplier)
    - [2.7 Luxury markup percent](#27-luxury-markup-percent)
    - [2.8 Active](#28-active)
    - [2.9 Effective from and effective until](#29-effective-from-and-effective-until)
  - [3. Rule selection](#3-rule-selection)
    - [3.1 How the API picks a rule](#31-how-the-api-picks-a-rule)
    - [3.2 When no rule matches](#32-when-no-rule-matches)
    - [3.3 When a new rule takes effect](#33-when-a-new-rule-takes-effect)
  - [4. Fare calculation](#4-fare-calculation)
    - [4.1 Formula](#41-formula)
    - [4.2 Stops](#42-stops)
    - [4.3 Corporate rides](#43-corporate-rides)
    - [4.4 Driver earnings](#44-driver-earnings)
  - [5. Worked example](#5-worked-example)
  - [6. Changing prices safely](#6-changing-prices-safely)
    - [6.1 Use staged changes](#61-use-staged-changes)
    - [6.2 Raising or lowering prices](#62-raising-or-lowering-prices)
    - [6.3 Surge pricing](#63-surge-pricing)
    - [6.4 Checklist before confirming](#64-checklist-before-confirming)
  - [7. Cancellation penalty and waiting fee](#7-cancellation-penalty-and-waiting-fee)
    - [7.1 Cancellation penalty](#71-cancellation-penalty)
    - [7.2 Waiting fee](#72-waiting-fee)
  - [8. Known gaps](#8-known-gaps)
<!-- /toc -->

<div class="page-break"></div>

## 1. About this reference

### 1.1 Scope

A pricing rule is one row in the `pricing_rules` table. It holds the rates for one ride type during one period. The API reads these rows whenever it prices a ride. Neither app reads the table directly: they see the result in fare estimates, offers and ride details.

Settings that change a fare after it is calculated live on the General Settings tab and are described in the System Configuration Reference: the mobile money fee (`Payments:MobileMoneyFeeRate`), waiting fees (`WaitingFee:*`), the over-driven threshold (`OverDrivenDistanceMultiplier`) and the commission rates (`Platform:*`). Corporate company rates are set on the Corporate Billing tab.

### 1.2 Who sees the result

| Audience | What they see |
| --- | --- |
| Rider app | The fare estimate for each ride type, with base fare, surge multiplier, minimum fare, stop surcharge and the mobile money channel fee. The booked ride carries the same breakdown. |
| Driver app | The fare and its breakdown on offers and ride details, plus `estimatedDriverEarnings` on each offer. |
| Admin portal | Rule rows on this tab, the change history per rule, and fares on ride records. |

## 2. Pricing rule fields

### 2.1 Ride type

Which service the rule prices: `ecoride_fast` or `ecoride_luxury`. The database also accepts `ecoride_corporate`, but corporate rides are priced from the active Luxury rule (see 4.3), so a corporate row has no effect on fares today.

### 2.2 Base fare

Fixed amount added to every trip before distance and time are counted. Seeded at `2000` for both ride types.

### 2.3 Per-kilometre rate

Amount charged per kilometre of the estimated route. Seeded at `2000` for both ride types.

### 2.4 Per-minute rate

Amount charged per minute of the estimated trip duration. Seeded at `0`, so time does not count unless you set a rate.

### 2.5 Minimum fare

The lowest fare the API will charge for the ride type. It is applied after surge, so it acts as a floor for short trips. Seeded at `2000`.

### 2.6 Surge multiplier

Multiplier applied to the subtotal. `1.00` means no surge, and the database rejects anything below `1.00`. Each intermediate stop adds `0.10` on top of this value (see 4.2).

### 2.7 Luxury markup percent

Percentage uplift applied to the base, distance and time parts of a Luxury fare. It is ignored for Fast rides, and also for corporate rides even though they use the Luxury rule. Seeded at `65` for Luxury and `0` for Fast.

### 2.8 Active

Only active rules are considered. Turning a rule inactive takes it out of pricing at once. If no other rule covers the ride type, new rides of that type cannot be priced (see 3.2).

### 2.9 Effective from and effective until

The period the rule applies to, in UTC. *Effective until* can be left empty for an open-ended rule. Two rules for the same ride type cannot share the same *effective from* time.

## 3. Rule selection

### 3.1 How the API picks a rule

For each ride type, the API takes the rules that are active, already started (*effective from* at or before now) and not yet ended (*effective until* empty or later than now). From those it uses the one with the latest *effective from*. That means you can schedule a price change in advance: add a new active rule with a future start time, and it takes over at that moment without touching the current rule.

### 3.2 When no rule matches

If no rule qualifies, the API cannot price the ride type. Estimates for that type fail and riders cannot book it. Before you deactivate or end a rule, make sure another active rule covers the same ride type from that moment on.

### 3.3 When a new rule takes effect

The rule is read at the moment of pricing: the rider's estimate, the booking, a destination change and the admin fare lock on completion. A change on this tab therefore affects new estimates straight away. A ride repriced later, for example after a destination change, uses the rule that is current at that time.

<div class="page-break"></div>

## 4. Fare calculation

### 4.1 Formula

For a trip of *km* kilometres and *min* minutes with *s* intermediate stops (at most 3):

```text
subtotal  = base_fare + per_km_rate × km + per_minute_rate × min
            (for Luxury, each part is multiplied by 1 + luxury_markup_percent / 100)
surge     = surge_multiplier + 0.10 × s
fare      = max(subtotal × surge, minimum_fare)
```

The API then adds anything that depends on how or when the rider pays: the reservation fee for scheduled rides, and the mobile money channel fee at `Payments:MobileMoneyFeeRate` when the rider pays with mobile money. Waiting fees and over-driven adjustments are added later in the trip.

### 4.2 Stops

Each intermediate stop raises the surge multiplier by `0.10`. With a surge multiplier of `1.00` and two stops, the subtotal is multiplied by `1.20`. A ride can have at most three stops. The rider's breakdown shows the stop surcharge as a separate amount.

### 4.3 Corporate rides

Corporate rides use the active **Luxury** rule, with two differences:

- When the company's travel policy sets a billing base fare or billing per-kilometre rate, those values replace the rule's base fare and per-kilometre rate. A company base fare of `0` is valid and is used as zero.
- The luxury markup is not applied.

The per-minute rate, minimum fare and surge multiplier still come from the Luxury rule. Corporate invoicing also falls back to the Luxury per-kilometre rate when a company has no rate of its own.

### 4.4 Driver earnings

The driver app shows estimated earnings on each offer as `fare × (1 − commission rate)`. The rate is `Platform:CommissionRate` for standard rides and `Platform:CorporateRidePlatformCommissionRate` for corporate rides. Corporate rides driven under a fleet show zero earnings on the offer, because the fleet settles them. Raising a fare therefore raises driver earnings in proportion, unless the commission rate changes too.

## 5. Worked example

A Fast ride and a Luxury ride over the same route: 8.4 km, 18 minutes, one intermediate stop. Both use the seeded rules (base `2000`, per km `2000`, per minute `0`, minimum `2000`, surge `1.00`) and the default 20% commission.

| Step | Fast | Luxury (65% markup) |
| --- | --- | --- |
| Base fare | 2,000 | 3,300 |
| Distance (8.4 × 2,000) | 16,800 | 27,720 |
| Time (18 × 0) | 0 | 0 |
| Subtotal | 18,800 | 31,020 |
| Surge (1.00 + 0.10 × 1 stop) | × 1.10 | × 1.10 |
| Fare after surge | 20,680 | 34,122 |
| Minimum fare check | 20,680 | 34,122 |
| Mobile money fee at 5% (if used) | + 1,034 | + 1,706.10 |
| Driver earnings on the offer (fare × 0.80) | 16,544 | 27,297.60 |

Final rider amounts are rounded by the fare rounding rules before payment. Use this table to check the effect of a change, not to predict an exact charge.

## 6. Changing prices safely

### 6.1 Use staged changes

Add, edit or deactivate rules on this tab, then press **Confirm changes**. The API applies every staged change in one transaction, checks that nobody else edited the same rule in the meantime, and writes an audit entry for each rule. If any change fails, none is applied. The change history for a rule is available from its row.

The API also has direct create, update and delete endpoints for pricing rules. They skip validation and do not write audit entries. Do not use them for routine price changes.

### 6.2 Raising or lowering prices

To change prices from a set time, add a new rule for the ride type with the new rates and a future *effective from*. Leave the current rule as it is. The new rule takes over automatically. Editing the live rule instead changes prices the moment you confirm.

### 6.3 Surge pricing

To run a surge, add a rule with a higher surge multiplier, for example `1.30`, and set *effective from* and *effective until* to the surge window. When the window ends, the previous rule applies again. Riders see the higher multiplier in their estimate.

### 6.4 Checklist before confirming

1. Each ride type still has an active rule that covers now and the near future.
2. The minimum fare still makes sense for the shortest common trips.
3. The Luxury markup still gives the intended gap over Fast.
4. Corporate customers are affected by any change to the Luxury base fare, per-kilometre rate, per-minute rate, minimum fare or surge, unless their company sets its own rates.
5. Drivers' estimated earnings move with the fare.

## 7. Cancellation penalty and waiting fee

One card per ride type shows a **Cancellation Penalty** and a **Waiting Fee** section: the active rule in effect now, or the ride type's first saved rule when none is active. Staged new rules do not show them. Both read and write ordinary system configurations, so the General Settings tab shows the same values. Use **Edit Cancellation Penalty** or **Edit Waiting Fee** from that card's actions menu, then press **Confirm changes**. The API validates the bounds below and writes an audit entry for each key.

### 7.1 Cancellation penalty

Only a super administrator can change the penalty settings; other administrators see them read-only, and the API rejects their changes. The waiting fee is not restricted.

The rider's wallet is charged `base + service fare share × service fare` only when all of these hold:

1. The penalty is on for the ride type (`CancellationPenalty:{rideType}:Enabled`, else `CancellationPenalty:Enabled`; off by default).
2. The rider cancels while the driver is on the way to the pickup.
3. The free cancellation window has passed since the driver accepted.
4. A driver position no more than 2 minutes old shows the driver has covered more than the approach threshold of the distance to the pickup. An arrival counts as 100 %.

Driver-fault reasons and corporate rides are never charged. The driver receives the penalty less the platform commission, as with a waiting fee, and sees it on the cancelled ride.

| Setting | Default | Bounds |
| --- | --- | --- |
| Penalty | Off | On or off |
| Service fare share | 5 % | 0–100 % |
| Penalty base | Pricing rule base fare | Base fare of the ride type's active rule in effect now (0 charges the service fare share only), or fixed amount |
| Fixed base | MWK 2,500 | MWK 0–100,000; also used when the ride type has no active rule |
| Approach threshold | 50 % | 0–100 % |
| Free cancellation window | 180 seconds (3 minutes) | 0–1,800 seconds |

**Values** chooses between this ride type's own values (`CancellationPenalty:{rideType}:{Setting}`) and the default values for all ride types (`CancellationPenalty:{Setting}`). Only values that differ from the default are saved for the ride type; the rest keep following the default. Choosing default values removes the ride type's own values, including its on/off switch. Each metric shows *This ride type* or *Default*.

The free cancellation window is also the rider's free-cancellation grace reported by the API. The rider app still shows its own 3-minute hint, so keep the default unless the rider app is updated.

### 7.2 Waiting fee

The waiting fee applies to all ride types, so each ride type's card shows the same values. Editing it from any of them changes the `WaitingFee:*` keys: on or off, free waiting (1–30 minutes), first tier length (1–120 minutes), and the first and second tier fees (MWK 0–100,000; the second must not be below the first). Arrivals after the change use the new settings.

### 7.3 Extra fare after a longer trip

Decides how we collect an extra fare after a longer trip, a changed route or a waiting fee (`Overdrive:CollectionMode`). It applies to all ride types except corporate rides, so each ride type's card shows the same value. All administrators see it; only super administrators see **Edit Extra Fare**.

- **Persistent** (default): the ride stays open until the extra fare is settled or our team completes it.
- **Loose**: the ride ends at once. We take the extra fare from the rider's wallet, which can go below zero, and the next ride collects the debt.

Cash rides work the same with both settings. A change counts for extra fares that start after it. The setting is not in the General Settings list, because it always needs a value. With an API version that does not know the setting, the card does not show. When we cannot load the saved settings, the card says so and shows no value.

## 8. Known gaps

| Item | What happens today | Suggested action |
| --- | --- | --- |
| Corporate rule rows | The database accepts `ecoride_corporate` rules, but pricing ignores them and uses the Luxury rule. | Set corporate rates per company on the Corporate Billing tab. |
| Luxury markup default | The seeded rows and the code default use `65`, but the database column default is `20`. A row inserted without a markup would get `20`. | Always enter the markup explicitly. |
| Minimum fare default | The seeded rows use `2000`, but the API's default for a new rule is `3500`. | Always enter the minimum fare explicitly. |
| Direct pricing endpoints | No validation and no audit entries. | Use staged changes on this tab. |
