# DentFlow Phase 2 — Image Asset Audit

> **Scope**: Complete audit of all existing media assets in `/public/images/`, referencing files (`index.html`, `src/*`, `server/*`), retention decisions, replacements, and cleanup.

---

## 1. Existing Asset Inventory & Decision Matrix

| File Path | Format / Size | Visual Quality Assessment | Usage / Keep vs Replace Decision |
|---|---|---|---|
| `/public/images/laminate-before.jpg` | JPG (42.8 KB) | Verified real clinical intraoral pre-treatment photo | **KEEP** — Primary gallery Case 1 Before |
| `/public/images/laminate-after.jpg` | JPG (38.8 KB) | Verified real clinical intraoral post-treatment photo | **KEEP** — Primary gallery Case 1 After |
| `/public/images/composite-before.jpg` | JPG (42.4 KB) | Verified real clinical pre-treatment spacing photo | **KEEP** — Primary gallery Case 2 Before |
| `/public/images/composite-after.jpg` | JPG (39.3 KB) | Verified real clinical post-composite alignment photo | **KEEP** — Primary gallery Case 2 After |
| `/public/images/ortho-before.jpg` | JPG (35.9 KB) | Verified real clinical crowding pre-ortho photo | **KEEP** — Primary gallery Case 3 Before |
| `/public/images/ortho-after.jpg` | JPG (33.5 KB) | Verified real clinical post-ortho alignment photo | **KEEP** — Primary gallery Case 3 After |
| `/public/images/bleaching-before.jpg` | JPG (46.5 KB) | Verified real clinical pre-bleaching photo | **KEEP** — Primary gallery Case 4 Before |
| `/public/images/bleaching-after.jpg` | JPG (36.8 KB) | Verified real clinical post-bleaching photo | **KEEP** — Primary gallery Case 4 After |
| `/public/images/avatar-sara.svg`, `avatar-amin.svg`, `avatar-niloofar.svg`, `avatar-alireza.svg`, `avatar-default.svg` | SVG (1.1–1.2 KB) | Clean minimalist vector testimonial avatars | **KEEP** — Non-photorealistic clean avatars for patient privacy in testimonials |
| `/public/images/hero-clinic.svg` | SVG (4.9 KB) | Generic geometric room illustration used as primary hero | **REPLACE & REMOVE** — Replaced by `/images/hero-clinic-interior.jpg` (hero + OG image) and `/images/brand-favicon.svg` |
| `/public/images/blog-implant.svg` | SVG (2.2 KB) | Flat schematic graphic | **REPLACE & REMOVE** — Replaced by `/images/service-cosmetic-implant.jpg` |
| `/public/images/blog-laminate.svg` | SVG (2.0 KB) | Flat schematic graphic | **REPLACE & REMOVE** — Replaced by `/images/about-dentist-consultation.jpg` |
| `/public/images/blog-halitosis.svg` | SVG (1.8 KB) | Flat schematic graphic | **REPLACE & REMOVE** — Replaced by `/images/dental-sterilization-suite.jpg` |
| `/public/images/laminate-before.svg`, `laminate-after.svg`, `composite-before.svg`, `composite-after.svg`, `ortho-before.svg`, `ortho-after.svg`, `bleaching-before.svg`, `bleaching-after.svg` | SVG (1.6–2.3 KB) | Unused duplicate SVG cartoons superseded by verified `.jpg` clinical photos | **REMOVE** — Unreferenced duplicates cleaned up to prevent fallback drift |
| `/public/images/teeth-crooked.svg`, `teeth-perfect.svg` | SVG (2.1 KB) | Unused legacy vector teeth placeholders | **REMOVE** — Unreferenced obsolete graphics |

---

## 2. Generated Photorealistic Replacement Assets (Batch of 6)

Generated via AI image synthesis and stored under `/public/images/`:

1. **`/public/images/hero-clinic-interior.jpg`** — Modern architectural dental clinic treatment suite in warm limestone and deep clinical teal (16:9). Replaces `hero-clinic.svg` and serves as OpenGraph banner.
2. **`/public/images/about-dentist-consultation.jpg`** — Senior dentist consulting a patient in a bright clinical suite with 3D intraoral digital scan monitor (4:3). Used in About section and Digital Smile Design articles.
3. **`/public/images/service-cosmetic-implant.jpg`** — Precision studio macro of titanium dental implant fixture and porcelain veneer model on warm travertine (4:3). Replaces `blog-implant.svg` and enriches Implant/Veneer service detail views.
4. **`/public/images/doctor-portrait-lead.jpg`** — Studio headshot portrait for lead specialist profile card (1:1). Note: small text appears on coat pocket in source image; UI uses clean badge framing and never fabricates academic degrees or license numbers in copy.
5. **`/public/images/service-orthodontics-care.jpg`** — Studio macro of clear orthodontic aligners and digital intraoral scanner tip on neutral limestone (4:3). Used in Orthodontics service detail & article presets.
6. **`/public/images/dental-sterilization-suite.jpg`** — Class-B vacuum autoclave and sealed sterile dental instrument cassettes in bright clinical sterilization suite (4:3). Used in About Sterilization pillar, Sterilization module, and oral hygiene articles.

---

## 3. Custom Clinical Vector Illustrations (Secondary Service & Team Slots)

To keep secondary treatment cards and educational sections visually distinctive without exceeding asset generation limits:
- `/public/images/brand-favicon.svg` — Clean DentFlow geometric emblem for `<link rel="icon">`
- `/public/images/pediatric-care-illustration.svg` — Warm, gentle vector clinical illustration for Pediatric Dentistry
- `/public/images/root-canal-illustration.svg` — Precision endodontic rotary & canal anatomy vector schematic
- `/public/images/preventive-bleaching-illustration.svg` — Light-activated whitening & enamel care vector schematic
- `/public/images/oral-surgery-illustration.svg` — Periodontal & atraumatic oral surgery vector schematic
- `/public/images/dental-team-illustration.svg` — Clinical specialist avatar crest for team members without dedicated portraits
