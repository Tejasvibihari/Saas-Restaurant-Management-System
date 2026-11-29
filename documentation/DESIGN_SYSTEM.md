# Restaurant SaaS: Design System & UI Guidelines

> **Audience:** every developer (and AI coding assistant) working on this project.
> **Purpose:** single source of truth for how the UI must look, feel, and behave. If something is not covered here, follow the closest rule and extend this document.

---

## 0. Scope & Ground Rules

**Goal:** a premium, dark, fintech-style dashboard adapted for restaurant management: dark charcoal cards, rounded surfaces, subtle borders, floating layouts, soft ambient glow, elegant typography, smooth micro-interactions.

**This is a visual redesign only.** You MUST preserve:

- Business logic and architecture
- Authentication and authorization (role-based permissions)
- Existing routes
- API integrations and real data

**You MUST NOT:**

- Build a crypto/finance app. The fintech look is a *visual reference only*.
- Replace real API data with hardcoded mock data.
- Remove existing functionality.
- Duplicate components that already exist. Reuse or extend them.

### Before you change anything

1. Inspect the project structure.
2. Identify the frontend framework and styling system (Tailwind, CSS Modules, styled-components, etc.).
3. Identify existing reusable components.
4. Understand current routes and role-based permissions.
5. Reuse existing components wherever possible. Wrap or restyle them instead of rewriting.

---

## 1. Design Tokens

All colors, radii, spacing, and shadows must come from tokens. **Never hardcode hex values in components.**

### 1.1 Colors

| Token | Value | Usage |
|---|---|---|
| `--bg-app` | `#050505` | Main app background |
| `--bg-card` | `#1C1C1E` | Default card surface |
| `--bg-card-secondary` | `#252527` | Nested cards, inputs, secondary buttons |
| `--bg-elevated` | `#2A2A2D` | Dropdowns, modals, popovers, hover surfaces |
| `--text-primary` | `#F5F5F7` | Headings, key values, primary content |
| `--text-secondary` | `#929296` | Labels, helper text, metadata |
| `--border-subtle` | `rgba(255,255,255,0.08)` | Card/input/divider borders |
| `--accent` | `#8AB4FF` | Primary accent: links, active states, focus rings, chart lines |
| `--success` | `#39D98A` | Completed, available, positive change |
| `--warning` | `#F5B942` | Pending, low stock, reserved |
| `--error` | `#FF5D65` | Cancelled, failed, destructive, negative change |

**Color rules**

- Use accent colors and gradients **sparingly**. They highlight, they do not decorate.
- Semantic colors (success/warning/error) are only for status and feedback, never for decoration.
- Text on dark surfaces uses `--text-primary` or `--text-secondary` only.
- Maintain WCAG AA contrast for all text.

#### CSS variables (reference implementation)

```css
:root {
  /* Surfaces */
  --bg-app: #050505;
  --bg-card: #1c1c1e;
  --bg-card-secondary: #252527;
  --bg-elevated: #2a2a2d;

  /* Text */
  --text-primary: #f5f5f7;
  --text-secondary: #929296;

  /* Borders */
  --border-subtle: rgba(255, 255, 255, 0.08);

  /* Brand / semantic */
  --accent: #8ab4ff;
  --success: #39d98a;
  --warning: #f5b942;
  --error: #ff5d65;

  /* Soft tints for badges / glows (accent & semantic @ 12–16%) */
  --accent-soft: rgba(138, 180, 255, 0.14);
  --success-soft: rgba(57, 217, 138, 0.14);
  --warning-soft: rgba(245, 185, 66, 0.14);
  --error-soft: rgba(255, 93, 101, 0.14);

  /* Radii */
  --radius-sm: 10px;
  --radius-md: 16px;
  --radius-lg: 20px;
  --radius-xl: 24px;
  --radius-pill: 999px;

  /* Shadows */
  --shadow-card: 0 8px 30px rgba(0, 0, 0, 0.35);
  --shadow-card-hover: 0 14px 40px rgba(0, 0, 0, 0.5);
  --glow-accent: 0 0 24px rgba(138, 180, 255, 0.18);
  --glow-success: 0 0 24px rgba(57, 217, 138, 0.25);

  /* Motion */
  --ease: cubic-bezier(0.22, 1, 0.36, 1);
  --dur-fast: 150ms;
  --dur-base: 220ms;
  --dur-slow: 320ms;
}
```

#### Tailwind mapping (if the project uses Tailwind)

```js
// tailwind.config.js
theme: {
  extend: {
    colors: {
      app: 'var(--bg-app)',
      card: 'var(--bg-card)',
      'card-2': 'var(--bg-card-secondary)',
      elevated: 'var(--bg-elevated)',
      primary: 'var(--text-primary)',
      secondary: 'var(--text-secondary)',
      accent: 'var(--accent)',
      success: 'var(--success)',
      warning: 'var(--warning)',
      error: 'var(--error)',
    },
    borderColor: { subtle: 'var(--border-subtle)' },
    borderRadius: { md: '16px', lg: '20px', xl: '24px' },
    boxShadow: {
      card: 'var(--shadow-card)',
      'card-hover': 'var(--shadow-card-hover)',
    },
    fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
  },
}
```

### 1.2 Typography

**Font:** Inter (fallback: `system-ui, -apple-system, "Segoe UI", sans-serif`).

| Role | Size | Weight | Color |
|---|---|---|---|
| Page title | 24–30px | 600–700 | primary |
| Section title | 16–20px | 600 | primary |
| Card title | 14–16px | 500–600 | primary |
| Body | 13–14px | 400–500 | primary / secondary |
| Supporting text | 11–12px | 400–500 | secondary |
| Big stat value | 28–36px | 600–700 | primary |

- Line height: 1.4–1.6 for body, 1.2–1.3 for headings.
- Use `font-variant-numeric: tabular-nums` for amounts, counts, and tables so digits align.
- Don't use more than 3 weights on a single screen.

### 1.3 Spacing

Use a 4px base scale: `4, 8, 12, 16, 20, 24, 32, 40, 48`.

- Card internal padding: **16–24px** (16 on mobile, 24 on desktop).
- Gap between cards: **16–24px**.
- Page padding: 16px (mobile), 24px (tablet), 32px (desktop).

### 1.4 Radius & Borders

- Cards: 16–24px radius (default **20px**).
- Inputs / secondary buttons: 12–14px radius.
- Primary buttons & badges: pill (`999px`).
- All surfaces use a **1px** `--border-subtle` border.

---

## 2. Core Components

Create these once, in a shared UI folder (e.g., `components/ui/`), and use them everywhere. Do not rebuild equivalents inside feature code.

| Component | Purpose |
|---|---|
| `DashboardCard` | Base floating card container |
| `StatCard` | Metric + label + trend |
| `StatusBadge` | Colored status pill |
| `PrimaryButton` | Main CTA |
| `SecondaryButton` | Secondary actions |
| `DataTable` | Responsive table with skeleton/empty states |
| `NotificationToast` | Slide-in feedback |
| `PageHeader` | Page title + actions |
| `SidebarNavigation` | App navigation |

If an equivalent component already exists in the project, **refactor it to match this spec** instead of creating a second one.

### 2.1 DashboardCard

```css
.dashboard-card {
  background: var(--bg-card);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);       /* 20px */
  padding: 24px;                         /* 16px on mobile */
  box-shadow: var(--shadow-card);
  transition: transform var(--dur-base) var(--ease),
              box-shadow var(--dur-base) var(--ease),
              border-color var(--dur-base) var(--ease);
}
.dashboard-card--interactive:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-card-hover);
  border-color: rgba(255, 255, 255, 0.14);
}
```

Rules:

- Solid dark charcoal. **No heavy glassmorphism** and no blur-everything. Cards must stay readable and professional.
- Optional faint top-edge gradient or ambient glow is allowed on *one* hero card per page at most.
- Hover lift only on **interactive** cards (clickable/navigable), not on every card.

### 2.2 StatCard

Contains: label (secondary, 12px) → value (28–36px, tabular) → trend chip (`+12.4%` in success, `-3.1%` in error) → optional sparkline/comparison text ("vs yesterday").

### 2.3 Buttons

**PrimaryButton**

- Light background (`#F5F5F7`), dark text (`#050505`), pill shape, weight 600, height 40–44px, padding `0 20px`.
- Hover: slightly dimmer background + `translateY(-1px)`. Active/pressed: `scale(0.98)`.
- Disabled: 40% opacity, `cursor: not-allowed`, no hover effects.
- Loading: inline spinner replaces/precedes label; button is disabled and width is preserved.
- Focus-visible: 2px `--accent` ring with 2px offset.

**SecondaryButton**

- Background `--bg-card-secondary`, 1px `--border-subtle`, text `--text-primary`, radius 12px or pill.
- Hover: background `--bg-elevated`. Same disabled/loading/focus behavior as primary.

**Destructive actions** use a secondary button with `--error` text/border. Never a bright red filled button. Always confirm in a modal.

> One primary button per view/section. Everything else is secondary.

### 2.4 StatusBadge

Pill, 11–12px, weight 500, 6px 10px padding, soft tinted background + matching text, optional 6px dot.

| Status (examples) | Variant |
|---|---|
| Completed, Paid, Available, Active, In stock | `success` |
| Pending, Preparing, Reserved, Low stock | `warning` |
| Cancelled, Failed, Out of stock, Overdue | `error` |
| New, Info, Dine-in/Takeaway/Delivery tags | `accent` / `neutral` |

Map statuses → variants in **one** central util (e.g., `getStatusVariant()`), never inline per page.

### 2.5 DataTable

- Header: 11–12px uppercase/medium, `--text-secondary`, no heavy background.
- Rows: 48–56px, divider `--border-subtle`, hover `rgba(255,255,255,0.03)`.
- Numeric columns right-aligned, tabular figures.
- Built-in: loading **skeleton rows**, empty state, error state, optional pagination/sort.
- Mobile: horizontally scrollable wrapper **or** collapses to stacked cards (title + key fields + status). Choose per table, based on column count.

### 2.6 Inputs & Forms

- Background `--bg-card-secondary`, 1px `--border-subtle`, radius 12px, height 40–44px, 14px text.
- Focus: border `--accent` + soft accent ring.
- Error: border `--error` + 12px error message below.
- Labels 12–13px `--text-secondary` above the field.

### 2.7 NotificationToast

- Elevated surface, 1px border, radius 16px, icon + title + optional description, auto-dismiss (4–6s), manual close.
- Enter: slide in + fade (from top-right on desktop, from top on mobile). Exit: fade out.
- Success toast: subtle green glow (`--glow-success`) and green icon.
- Must be `role="status"` / `aria-live="polite"` (errors: `role="alert"`).

### 2.8 Modal

- Overlay `rgba(0,0,0,0.6)`. Panel: `--bg-elevated`, radius 24px, 1px border, padding 24px.
- Enter: fade + scale from 0.96 → 1 (220ms). Exit: reverse.
- Trap focus, close on `Esc`, restore focus on close.
- Mobile: may render as a bottom sheet.

### 2.9 Loading & Empty States

- Use **skeletons** (shimmer, low-contrast) for cards/tables/lists and **small spinners** for buttons/inline actions.
- Empty states: simple icon, one-line explanation, and a relevant action button.

---

## 3. Layout

### 3.1 App Shell

```
┌────────────┬──────────────────────────────────────────┐
│            │  Top bar: title · search · bell · profile │
│  Sidebar   ├──────────────────────────────────────────┤
│  (dark)    │                                          │
│            │   Floating card grid (main content)      │
│            │                                          │
└────────────┴──────────────────────────────────────────┘
```

### 3.2 Sidebar

Contents, in order:

1. Application logo
2. Current restaurant name
3. **Branch selector**
4. Navigation: **Dashboard, Orders, POS, Tables, Menu, Inventory, Staff, Reports, Settings**

Style & behavior:

- Dark surface (`--bg-app` or slightly lifted), 1px right divider (`--border-subtle`), width ~260px (collapsed ~72px icon-only).
- Nav item: 40–44px height, radius 12px, icon + label. Inactive = `--text-secondary`; hover = subtle surface + primary text; **active** = `--bg-card-secondary` surface + primary text + accent icon/indicator.
- Smooth transitions for hover, active, and collapse.
- **Role-based visibility is preserved.** Only render items the user is authorized to see, using the existing permission system.
- Mobile/tablet: collapses into an off-canvas drawer opened by a hamburger button in the top bar.

### 3.3 Top Navigation

Minimal and clean. Contains:

- Current page title (left)
- Search
- Notifications (bell with unread dot)
- User profile menu
- **Current branch indicator**

Height ~64px, background transparent or `--bg-app`, optional bottom border. Sticky.

### 3.4 Main Content Grid

- Responsive CSS grid, 12 columns on desktop, generous 16–24px gaps.
- Should feel like **floating cards**, not a dense admin panel. Prefer fewer, larger, well-spaced cards.
- Max content width ~1440px, centered on very large screens.

---

## 4. Dashboard Page

Required cards:

| Card | Must display |
|---|---|
| **Revenue** | Today's revenue, % change, revenue chart, comparison with previous period |
| **Orders** | Total, pending, completed, cancelled |
| **Table Status** | Available, occupied, reserved, occupancy % |
| **Recent Orders** | Order #, customer, order type, amount, status, time (compact list/table) |
| **Popular Items** | Item image, name, quantity sold, revenue |

Rules:

- All numbers come from the **real API**. Show skeletons while loading and proper empty/error states.
- Chart styling: accent line/area (`--accent`), faint gridlines (`--border-subtle`), no heavy fills, tooltip on elevated surface, previous period as a dashed/low-opacity line.
- Hero layout suggestion (desktop): Revenue (wide) + Orders / Table Status stacked; Recent Orders (wide) + Popular Items below.

---

## 5. Other Pages

Apply the same tokens, components, and motion to all of these. **Pick the layout that fits the task; do not force every screen into the dashboard card arrangement.**

| Page | Recommended layout |
|---|---|
| Orders management | Filter bar + `DataTable`; side drawer for order details |
| POS & billing | Split view: menu grid (left) + current order/cart & payment (right); large touch targets |
| Kitchen order management | Column/board view by status (New → Preparing → Ready), large readable cards, timers |
| Table management | Visual floor grid of table tiles color-coded by status |
| Menu management | Category tabs + item cards/table with images, availability toggle |
| Inventory | `DataTable` with stock level indicators and low-stock `warning` badges |
| Staff management | Table/cards with role badges, shift info, permissions |
| Branch management | Branch cards with key stats and actions |
| Subscription & billing | Plan card(s), usage meters, invoice `DataTable` |
| Reports & analytics | Date-range controls + chart cards + exportable tables |

Every page starts with a `PageHeader` (title, optional subtitle, primary action on the right).

---

## 6. Interaction & Animation

Subtle and purposeful. **Avoid excessive animation, distracting glow, or unnecessary motion.**

| Element | Behavior |
|---|---|
| Interactive cards | Lift `translateY(-2px)` + stronger shadow on hover |
| Buttons | Smooth hover transition; `scale(0.98)` on press |
| Notifications | Slide in + fade |
| Success states | Subtle green glow, briefly |
| Loading | Skeletons or small inline indicators |
| Modals | Fade + scale (0.96 → 1) |
| Sidebar nav | Smooth color/background transitions; smooth collapse |

Guidelines:

- Durations: 150ms (micro), 220ms (standard), 320ms (large). Easing: `cubic-bezier(0.22, 1, 0.36, 1)`.
- Animate only `transform`, `opacity`, `background-color`, `border-color`, `box-shadow`.
- Use CSS transitions or the animation library **already installed** (do not add a new one without approval).
- **Respect reduced motion:**

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
```

---

## 7. Responsive Design

Must work on desktop, laptop, tablet, and mobile.

| Breakpoint | Width | Behavior |
|---|---|---|
| Mobile | < 640px | Sidebar hidden (drawer), single-column stacked cards, 16px padding |
| Tablet | 640–1023px | Collapsed/drawer sidebar, 2-column grid |
| Laptop | 1024–1439px | Full sidebar, 12-col grid |
| Desktop | ≥ 1440px | Full sidebar, max-width container |

On smaller screens:

- Collapse the sidebar into a drawer.
- Stack dashboard cards.
- Tables → horizontal scroll **or** card list.
- Keep important actions (e.g., "New order", "Checkout") reachable, using a sticky bottom bar or FAB if needed.
- Touch targets ≥ 44×44px. Maintain readable type and spacing.

---

## 8. Accessibility

- Keyboard reachable and visible focus (`--accent` ring) on every interactive element.
- Contrast ≥ 4.5:1 for body text.
- Never rely on color alone. Pair status colors with text/icons.
- Semantic HTML, proper ARIA for modals, toasts, menus, tabs.
- Icon-only buttons need `aria-label`.

---

## 9. Do & Don't

| ✅ Do | ❌ Don't |
|---|---|
| Use design tokens/variables | Hardcode hex values or pixel magic numbers |
| Reuse shared components | Create near-duplicate components |
| Keep one primary button per section | Fill the UI with white buttons |
| Use accent/gradients sparingly | Add glows and gradients everywhere |
| Use real API data + skeletons | Ship hardcoded mock data |
| Keep layouts airy and card-based | Cram dense admin tables on every page |
| Preserve auth, roles, routes | Touch authentication or authorization logic |
| Test on all breakpoints | Design desktop-only |

---

## 10. Suggested File Structure

```
src/
  styles/
    tokens.css            # CSS variables from §1
    globals.css           # base styles, reduced-motion
  components/
    ui/
      DashboardCard.*
      StatCard.*
      StatusBadge.*
      PrimaryButton.*
      SecondaryButton.*
      DataTable.*
      NotificationToast.*
      PageHeader.*
    layout/
      SidebarNavigation.*
      TopNavigation.*
      AppShell.*
```

*(Adapt to the project's existing conventions. Don't restructure the repo just to match this tree.)*

---

## 11. Definition of Done (PR Checklist)

- [ ] Uses only design tokens (no stray hex values)
- [ ] Reuses shared components; no duplicates introduced
- [ ] Cards: charcoal background, subtle border, 16–24px radius, soft shadow, consistent padding
- [ ] Single primary button per section; secondary buttons follow spec
- [ ] Status colors go through `StatusBadge` / central mapping
- [ ] Loading (skeleton), empty, and error states implemented
- [ ] Hover/press/focus/disabled states implemented
- [ ] Animations subtle; `prefers-reduced-motion` respected
- [ ] Works on mobile, tablet, laptop, desktop
- [ ] Keyboard and screen-reader accessible
- [ ] Real API data used; no mock data left in
- [ ] Auth, role-based permissions, and routes unchanged
- [ ] Visual result feels like a premium dark fintech dashboard adapted for restaurants

---

## 12. North Star

> A premium, modern, dark dashboard for restaurant management: dark charcoal cards, rounded surfaces, subtle borders, floating layouts, soft gradients, elegant typography, and smooth interactions. Prioritize **usability, readability, consistency, and a polished, production-ready finish.**