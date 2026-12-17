# Mercury Design System — Plaan source of truth

> Light-only product UI. Extracted from Mobbin Mercury web screens + measured dashboard tokens.
> Collection: [Plaan Mercury Migration](https://mobbin.com/collections/46ce5943-f533-4914-9698-238846e0667a/mobile/screens)

## Principles

1. One indigo accent (`#5266eb`) for primary actions and checked controls — everything else stays in the paper/ink neutral ramp.
2. Separate surfaces with tone (`#ffffff` on `#fbfcfd`), not heavy borders or shadows.
3. Primary CTAs are pills (`rounded-full`). Inputs, filter chips, and cards use soft radii (`8px` / `12px`).
4. No dark theme. Light is the only mode.
5. Do not invent new colors, radii, or shadows outside this document.
6. **Composition over tokens** — screens must match Mercury layout patterns (top bar, quiet sidebar, welcome + pill actions, list title → filter toolbar → metric row → airy table), not only palette swaps.

## Screen compositions

### App shell
- Left sidebar ~240px white (`surface-1`), org name at top, soft active nav wash, Command entry, footer avatar.
- Sticky top bar: centered pill search (“Search for anything” + ⌘K), outline “Quick create”, bell, avatar.
- Main canvas `#fbfcfd` with generous page padding (`px-10 py-8`).

### Home / dashboard
- Greeting: `Welcome, {name}` at ~32px.
- Horizontal pill action row (first primary indigo, rest soft secondary).
- White `rounded-xl` metric cards and section cards in a breathable grid.

### List / ledger screens (`ListPageShell`)
1. Large page title + primary pill CTA
2. Toolbar: pill search + outline `FilterToolbar` selects (not dense Linear chips)
3. Open metric row (`SummaryStrip` default)
4. Soft white table card; `Table variant="list" bare` with airy row padding

## Mobbin citations

| Pattern | Screen |
| --- | --- |
| Dashboard / home cards | [d575358b](https://mobbin.com/screens/d575358b-679b-4d52-aa98-5026970291b3) |
| Transactions table | [868560a8](https://mobbin.com/screens/868560a8-9acb-41d7-9708-82730b1257ad) |
| Journal / form | [8afde005](https://mobbin.com/screens/8afde005-b4ba-41bc-8b24-49f64addd886) |
| Modal + pill CTA | [e53a7631](https://mobbin.com/screens/e53a7631-631f-46a9-8dd3-518f242c2747) |
| Books transactions | [bad0bbdd](https://mobbin.com/screens/bad0bbdd-bcae-4932-82fa-d42d249dd488) |
| Home money cards | [77963885](https://mobbin.com/screens/77963885-5965-4f86-81f8-32dbffe67dc9) |
| Multi-step form | [ca6f4f43](https://mobbin.com/screens/ca6f4f43-fae6-423a-b93e-e8a5aac50c07) |
| Login | [85da4e09](https://mobbin.com/screens/85da4e09-98b5-4461-b34b-3653b5083e6f) |

## Colors

| Token | Value | Role |
| --- | --- | --- |
| canvas | `#fbfcfd` | App background |
| surface-1 | `#ffffff` | Cards, modals, table shell |
| surface-2 | `#f4f5f9` | Sidebar wash, table header, muted panels |
| surface-3 | `#ededf3` | Soft secondary fills |
| surface-4 | `#ffffff` | Raised white |
| hairline | `#e4e4ea` | Default borders |
| hairline-strong | `#c3c3cc` | Emphasized rules |
| ink | `#272735` | Primary text |
| ink-muted | `#363644` | Strong secondary |
| ink-subtle | `#535461` | Labels, captions |
| ink-tertiary | `#70707d` | Placeholders, hints |
| primary | `#5266eb` | Primary pill, links, checked |
| primary-hover | `#4556d6` | Primary hover |
| primary-focus | `#5266eb` | Focus ring |
| primary-soft | `#edecfb` | Soft secondary pill / active chip |
| success | `#1f8a4c` | Money-in / success |
| warning | `#c27803` | Warning |
| destructive | `#d14343` | Errors / failed badges |
| info | `#5266eb` | Info |

## Typography

Licensed-safe stack (Arcadia unavailable): `Inter`, system UI.

| Role | Size | Weight | Tracking |
| --- | --- | --- | --- |
| Page title | 28px / 1.29 | 500 | -0.02em |
| Section title | 18–20px | 500 | -0.01em |
| Body / UI | 14–16px | 400–500 | normal |
| Caption / label | 12–13px | 500 | normal |
| Table header | 12px | 500 | normal |
| Mono / refs | 13px tabular | 400 | normal |

## Radii

| Element | Value | Tailwind |
| --- | --- | --- |
| Small chrome / checkbox | 4px | `rounded-xs` / `rounded` |
| Inputs, filter outline buttons, nav item | 8px | `rounded-md` |
| Cards, tables, modals | 12px | `rounded-lg` |
| Primary / secondary pills, badges | 9999px | `rounded-full` |

## Shadows

| Name | Value | Use |
| --- | --- | --- |
| flat | none | Buttons, inputs, most cards |
| card-tint | `0 10px 16px rgba(28,28,35,0.02), 0 6px 10px rgba(28,28,35,0.04), 0 0 3px rgba(28,28,35,0.09)` | Floating panels / modals |
| panel | `0 20px 44px rgba(28,28,35,0.12)` | Modals / drawers |

## Components

### Button — primary
- bg `#5266eb`, text white, `rounded-full`, height 32–40px, no shadow
- hover `#4556d6`

### Button — secondary
- bg `#edecfb` or `#f4f5f9`, text `#272735`, `rounded-full`, no shadow

### Button — outline / filter
- white bg, `1px` hairline, `rounded-md` (product filter chrome)

### Button — ghost
- transparent, text ink-subtle, hover surface-2

### Input / Select / DateField
- white or surface-2 fill, hairline border, `rounded-md` (8px), focus ring `primary/25`
- labels: 12–13px ink-subtle above or stacked

### Checkbox
- 16px, `rounded` (4px), unchecked hairline; checked primary fill + white check

### Switch
- track soft, thumb white; on = primary

### Badge / chips
- `rounded-full`, soft tint fills, optional status dot

### Tabs
- underline active indicator (dark hairline), muted inactive labels

### Nav item
- active: surface-2 / surface-3 soft rounded-md fill; inactive transparent; thin line icons

### Modal / Drawer
- white surface-1, `rounded-lg`, soft panel shadow, light dim overlay (`black/40`)

### Table
- white shell, `rounded-lg`, hairline border; header surface-2; row hover surface-2; selection primary-soft wash

## Do / Don't

**Do:** map UI through kit tokens; keep business logic untouched; cite Mobbin when adding a new pattern.

**Don't:** add `dark:` variants; hardcode Linear lavender `#5e6ad2`; invent accent hues; put shadows on buttons; use 8px radius on primary CTAs (use pill).
