# DentFlow Image Assets Manifest

Canonical inventory of all media files served from `/public/images/` (`GET /images/:file`).

| File Name | Path | Format | Purpose & Components |
|---|---|---|---|
| `hero-clinic-interior.jpg` | `/images/hero-clinic-interior.jpg` | JPEG | Hero main showcase (`HeroSection`), OpenGraph card (`index.html`), default image fallback (`ImageWithFallback`), RichText preset |
| `about-dentist-consultation.jpg` | `/images/about-dentist-consultation.jpg` | JPEG | About 3D consultation visual (`AboutSection`), Veneer/Comparison blog post cover (`data.ts`, `seed.ts`) |
| `service-cosmetic-implant.jpg` | `/images/service-cosmetic-implant.jpg` | JPEG | Implant & Cosmetic Veneer service detail (`ServicesSection`), Implant care article cover (`data.ts`, `seed.ts`, `ArticlesTab`) |
| `doctor-portrait-lead.jpg` | `/images/doctor-portrait-lead.jpg` | JPEG | Lead specialist card (`AboutSection`, `TeamSection`, default `DoctorProfile`) |
| `service-orthodontics-care.jpg` | `/images/service-orthodontics-care.jpg` | JPEG | Orthodontics service detail (`ServicesSection`), article preset (`ArticlesTab`, `RichTextEditor`) |
| `dental-sterilization-suite.jpg` | `/images/dental-sterilization-suite.jpg` | JPEG | Sterilization pillar (`AboutSection`), Sterilization module (`InventoryTab`), Oral hygiene/Halitosis article cover (`data.ts`, `seed.ts`) |
| `laminate-before.jpg` / `laminate-after.jpg` | `/images/laminate-*.jpg` | JPEG | Gallery Case 1 Before/After (`GallerySection`, `data.ts`, `seed.ts`) |
| `composite-before.jpg` / `composite-after.jpg` | `/images/composite-*.jpg` | JPEG | Gallery Case 2 Before/After (`GallerySection`, `data.ts`, `seed.ts`) |
| `ortho-before.jpg` / `ortho-after.jpg` | `/images/ortho-*.jpg` | JPEG | Gallery Case 3 Before/After (`GallerySection`, `data.ts`, `seed.ts`) |
| `bleaching-before.jpg` / `bleaching-after.jpg` | `/images/bleaching-*.jpg` | JPEG | Gallery Case 4 Before/After (`GallerySection`, `data.ts`, `seed.ts`) |
| `brand-favicon.svg` | `/images/brand-favicon.svg` | SVG | Site favicon (`index.html`) |
| `pediatric-care-illustration.svg` | `/images/pediatric-care-illustration.svg` | SVG | Pediatric Dentistry service visual (`ServicesSection`, `ServiceIcon` detail card) |
| `root-canal-illustration.svg` | `/images/root-canal-illustration.svg` | SVG | Endodontics / Root Canal service visual (`ServicesSection`) |
| `preventive-bleaching-illustration.svg` | `/images/preventive-bleaching-illustration.svg` | SVG | Laser Bleaching service visual (`ServicesSection`) |
| `oral-surgery-illustration.svg` | `/images/oral-surgery-illustration.svg` | SVG | Oral Surgery & Gum Therapy service visual (`ServicesSection`) |
| `dental-team-illustration.svg` | `/images/dental-team-illustration.svg` | SVG | Associate specialist card fallback visual (`TeamSection`) |
| `avatar-sara.svg`, `avatar-amin.svg`, `avatar-niloofar.svg`, `avatar-alireza.svg`, `avatar-default.svg` | `/images/avatar-*.svg` | SVG | Privacy-preserving testimonial patient avatars (`TestimonialsFaqSection`, `ReviewsTab`) |
