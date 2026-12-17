# Illusory ERP — UI/UX Design Brief

## 1. Brand & Aesthetic
- **Brand**: Illusory Design Studios Pvt. Ltd. — clean, studio-grade SaaS ERP (no third-party branding).
- **Themes**: Dark theme default + Light theme toggle (`dark:` Tailwind classes across all pages).
- **Typography**: `Plus Jakarta Sans`, tabular numbers for timers and attendance metrics.

## 2. Design System & Components
- **Shared Primitives**: `PageHeader`, `Card`, `Button`, `Badge`, `DataTable`, `Drawer`, `Modal`, `ToastProvider`, `ConfirmDialog` (zero native `window.alert`/`confirm`).
- **Feedback & States**: Skeleton loaders, friendly empty states ("Nothing here yet", "Nothing added yet"), inline field validation, crisp `scale(0.98)` tap feedback, keyboard-safe `scroll-margin-bottom: 120px`.
- **Responsiveness**: Tested across `360px`, `390px`, `768px`, and `1440px` viewports with zero horizontal overflow.
