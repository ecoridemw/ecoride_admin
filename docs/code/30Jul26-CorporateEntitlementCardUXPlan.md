# Implementation Plan: Corporate Entitlement Card UX & Custom Hub Artwork Integration

**Document Date:** 30 July 2026

**Target Repositories:** `ecoride` (.NET API Backend) & `ecoride_rider` (Flutter App)

---

## Goal Description

Enhance the Flutter Rider App (`ecoride_rider`) Corporate Hub UI (`_EntitlementCard`) to:

1. **Dynamic Custom Background**: Wire in the company profile decoration image uploaded via Corporate Admin (`hubDecorationUrl`) into `_EntitlementCard` as a high-resolution network decoration image with fallback to local asset hero graphic.
2. **Amount Spent & Percentage Remaining Badge**: Shift primary card metric from "Remaining Allowance" to **Amount Spent** (`totalSpend`), and render the remaining allowance as an interactive percentage badge (e.g., `75% remaining` or `Company Billed`).
3. **Allowance Details Bottom Sheet Overlay**: Add tap interaction on the remaining allowance badge to open an interactive modal bottom sheet displaying exact monetary allowance, spend progress, cycle period, and policy rules.
4. **Backend DTO Integration**: Pass `HubDecorationUrl` from backend entity down to `CorporateAccountStatusResponse` in the `ecoride` .NET API.

---

## User Review Required

> [!IMPORTANT]
> **Primary Display Metric Change**: The entitlement hero card will now highlight **Total Amount Spent** as the main headline figure, while placing **Remaining Allowance** in a badge tag that opens an interactive detailed modal when tapped.

> [!NOTE]
> **Image Network Fallback**: If a company has not uploaded custom hub decoration artwork in the corporate portal, `_EntitlementCard` will smoothly fallback to `assets/images/heros/corporate-hero-bg.png`.

---

## Open Questions

> [!NOTE]
>
> 1. Should the primary "Amount Spent" text display lifetime total spend (`entitlement.totalSpend`) or current cycle/period spend? (*Currently defaulting to lifetime `totalSpend` with cycle breakdown inside the overlay modal*).

---

## Proposed Changes

### Component 1: `ecoride` (.NET API Backend)

#### [MODIFY] `services/api/DTOs/Corporate/CorporateDtos.cs`

- Add `public string? HubDecorationUrl { get; set; }` to `CorporateAccountStatusResponse`.

```csharp
public sealed class CorporateAccountStatusResponse
{
    public Guid CompanyId { get; set; }
    public string? CompanyName { get; set; }
    public string? HubDecorationUrl { get; set; }
    // ... existing properties
}
```

#### [MODIFY] `services/api/Controllers/Corporate/CorporateController.cs`

- In `GetMyStatus()`, populate `HubDecorationUrl = corporateUser.Company?.HubDecorationUrl`.

---

### Component 2: `ecoride_rider` (Flutter App)

#### [MODIFY] `lib/src/models/corporate.dart`

- Add `final String? hubDecorationUrl;` to `CorporateEntitlement`.
- Deserialize `hubDecorationUrl` from JSON in `fromJson()` and serialize in `toJson()`.

```dart
class CorporateEntitlement {
  final String companyId;
  final String companyName;
  final String? hubDecorationUrl;
  // ...
}
```

#### [MODIFY] `lib/src/pages/corporate/corporate_hub_page.dart`

- Refactor `_EntitlementCard`:
  - **Decoration Image**: Use `NetworkImage(entitlement.hubDecorationUrl!)` when `hubDecorationUrl` is non-null & non-empty; fallback to `AssetImage('assets/images/heros/corporate-hero-bg.png')`.
  - **Card Header & Badge**: Replace static status badge with an interactive remaining percentage badge (`GestureDetector` + styled container/badge).
  - **Card Body Metric**: Display "AMOUNT SPENT" label and `money(entitlement.totalSpend)` value.
  - **Tap Overlay Method (`_showAllowanceDetailsOverlay`)**: Show modal bottom sheet with:
    - Allowance breakdown progress bar.
    - Total allowance vs remaining balance formatted in MWK.
    - Billing period cycle (`allowancePeriod`).
    - Company policy allowance rules.

```dart
// Snippet concept for Network vs Asset Image:
ImageProvider get _bgImage {
  final url = entitlement.hubDecorationUrl;
  if (url != null && url.trim().isNotEmpty) {
    return NetworkImage(url.trim());
  }
  return const AssetImage('assets/images/heros/corporate-hero-bg.png');
}
```

---

## Verification Plan

### Automated Tests

1. **Backend Build & API Tests**:
   - Run `dotnet build` in `services/api/Ecoride.API.csproj`.
2. **Flutter Rider App Tests**:
   - Run `flutter test test/corporate_pages_test.dart` and `flutter test test/corporate_provider_test.dart` in `ecoride_rider`.

### Manual Verification

1. **Hub Decoration Artwork**:
   - Upload custom decoration artwork in Ecoride Corporate Admin (`/company-profile`).
   - Open Ecoride Rider app -> Corporate Hub (`/corporate`). Verify the company's uploaded decoration artwork renders as the card background.
2. **Amount Spent & Percentage Badge**:
   - Verify card displays "AMOUNT SPENT" with money value.
   - Verify badge displays remaining percentage (or "Billed to Company").
3. **Allowance Modal Overlay**:
   - Tap the remaining badge. Verify the bottom sheet opens showing full breakdown, progress bar, and policy details.
