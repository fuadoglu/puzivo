<div align="center">

<img src="docs/assets/readme/hero.svg" alt="PUZIVO — Relax. Connect. Compete. — www.puzivo.me" width="100%">

<h1>PUZIVO</h1>

<strong>Every picture. A new challenge.</strong>

Şaquli şəkil puzzle oyunu · Qlobal sosial yarış platforması<br>
Portrait-first picture puzzle game · Global social competition platform

[![Foundation governance](https://github.com/fuadoglu/puzivo/actions/workflows/foundation.yml/badge.svg?branch=main)](https://github.com/fuadoglu/puzivo/actions/workflows/foundation.yml)
[![Phase: Foundation 2.0](https://img.shields.io/badge/Phase-Foundation%202.0-354D36?style=flat-square)](STATUS.md)
[![Target platforms](https://img.shields.io/badge/Target-iOS%20%7C%20Android%20%7C%20Web-263A29?style=flat-square)](#en-platforms)
[![Locales planned](https://img.shields.io/badge/Locales-30%2B%20planned-354D36?style=flat-square)](docs/product/IDENTITY_GEO.md)
[![Infrastructure](https://img.shields.io/badge/Infrastructure-Free--tier%20first-263A29?style=flat-square)](docs/infrastructure/COST_BUDGET.md)

[**Azərbaycan dili**](#az) · [**English**](#en) · [**Website**](https://www.puzivo.me) · [**Support**](mailto:support@puzivo.me)

</div>

> [!IMPORTANT]
> **Layihə statusu / Project status:** Foundation 2.0 — pre-implementation. Aşağıdakı məhsul imkanları planlaşdırılan release əhatəsidir; hazır tətbiq, canlı API və market buraxılışı deyil. / The capabilities below describe the planned release scope, not an already deployed application, live API, or store release. See [STATUS.md](STATUS.md) and [verification evidence](reports/foundation/2026-12-04.md). Website and support address are designated contacts; their operational availability has not been verified.

---

<a id="az"></a>

# Azərbaycan dili

**PUZIVO** — istənilən yaşda və müxtəlif dillərdə danışan oyunçuların şaquli şəkil puzzle-larını bir barmaqla həll edə, rahatlaşa, şəxsi rekordlarını inkişaf etdirə və dostları ilə yarışa biləcəyi qlobal mobil və veb oyun platformasıdır.

Məqsəd sadə idarəetmə ilə dərin funksionallığı birləşdirməkdir. Oyunçunun hesab, server, reklam infrastrukturu və ya mürəkkəb qaydalar haqqında düşünməsinə ehtiyac yoxdur.

**Rahatlaş. Əlaqə qur. Yarış.**

**Mündəricat:** [Məhsul](#az-product) · [Oyun mexanikası](#az-game) · [UX](#az-ux) · [Platformalar](#az-platforms) · [Texnologiya](#az-tech) · [Arxitektura](#az-arch) · [Reklam](#az-ads) · [Təhlükəsizlik](#az-security) · [Repository](#az-repo) · [İcra](#az-roadmap) · [Başlanğıc](#az-start) · [Əlaqə](#az-contact)

<a id="az-product"></a>

## <img src="docs/assets/readme/icons/layers.svg" width="24" height="24" alt=""> 01 · Məhsul və funksional imkanlar

| Modul | Planlaşdırılan funksionallıq |
|---|---|
| <img src="docs/assets/readme/icons/play.svg" width="24" height="24" alt=""> **Relax** | Limitsiz klassik puzzle konfiqurasiyaları, vaxt təzyiqi və uduzma cəzası olmadan; adaptiv çətinlik, ipucu, önizləmə, geri alma, qalereya. |
| <img src="docs/assets/readme/icons/trophy.svg" width="24" height="24" alt=""> **Compete** | Eyni şəkil, seed və qaydalarla rəsmi gündəlik yarışlar; qlobal, ölkə və regional reytinq, həftəlik/aylıq nəticələr, şəxsi rekordlar. |
| <img src="docs/assets/readme/icons/users.svg" width="24" height="24" alt=""> **Leagues** | Şəxsi liqa yaratmaq, ad və dövr seçmək, dostları dəvət etmək, üzvlər və mövsüm nəticələrini idarə etmək; açıq liqa kəşfi sonrakı mərhələdir. |
| <img src="docs/assets/readme/icons/image.svg" width="24" height="24" alt=""> **Create** | Öz şəklindən lokal puzzle hazırlamaq; ayrıca razılıqla private storage-a yükləyib dəvət vasitəsilə paylaşmaq; linkdən veb oyun. |
| <img src="docs/assets/readme/icons/globe.svg" width="24" height="24" alt=""> **Global** | 30+ dil hədəfi, avtomatik cihaz dili, ölkəyə uyğun ehtiyat dil, əl ilə dil seçimi, RTL, ölkə reytinqi və reklam ölkəsinin ayrılması. |
| <img src="docs/assets/readme/icons/offline.svg" width="24" height="24" alt=""> **Offline** | İlk oyunun internet olmadan açılması, paketlənmiş 20–30 lisenziyalı başlanğıc şəkli, lokal progress və avtomatik resume; server qayıtdıqda idempotent sinxronizasiya. |
| <img src="docs/assets/readme/icons/heart.svg" width="24" height="24" alt=""> **Identity** | Məcburi qeydiyyat yoxdur; offline lokal UUID, online unikal oyunçu nömrəsi, istəyə görə nickname və Apple/Google/e-mail ilə hesab qorunması. |
| <img src="docs/assets/readme/icons/settings.svg" width="24" height="24" alt=""> **Control Center** | Toplu şəkil yükləmə, crop, avtomatik çətinlik profilləri, kolleksiyalar, moderasiya, reytinqlər, reklam kampaniyaları, ölkə analitikası və audit. |
| <img src="docs/assets/readme/icons/ads.svg" width="24" height="24" alt=""> **PUZIVO Ads** | Ölkəyə hədəflənən birbaşa şəkil reklamları, könüllü sponsorlu puzzle/kolleksiya/liqalar və native AdMob ehtiyatı. |

İlk release üçün canlı duel, açıq çat, virtual valyuta, pullu reytinq üstünlüyü, açıq foto lenti və reklamverənin self-service portalı nəzərdə tutulmur. İstifadəçi məzmunu, reklam və onlayn yarışlar təhlükəsizlik, yaş siyasəti və uyğunluq yoxlamalarından sonra aktivləşdiriləcək.

Ətraflı: [məhsul spesifikasiyası](docs/product/PRODUCT_SPEC.md) · [konstitusiya](PRODUCT_CONSTITUTION.md).

<a id="az-game"></a>

## <img src="docs/assets/readme/icons/play.svg" width="24" height="24" alt=""> 02 · Oyun mexanikası və şəkil generasiyası

- Bütün oyun sahələri **portrait** formatdadır. 2:3 ilkin dizayn nisbətidir; real cihaz testləri ilə kalibrasiya ediləcək.
- Bir barmaqla drag-and-swap və tap-and-swap; düzgün nisbi qonşuluqda hissələr arasındakı sərhəd yox olur. Birləşmiş hissələr daimi kilidlənmir.
- İstənilən iki fərdi hissənin yeri dəyişdirilə bilər. Qrup hərəkəti yalnız qanuni, üst-üstə düşməyən hədəflərə atomik tətbiq olunur; etibarsız hərəkət vəziyyəti dəyişmir.
- Eyni şəkil versiyası, crop, grid, seed, generator və ruleset versiyası eyni puzzle yaradır. Rəsmi yarışda bu parametrlər dəyişməzdir.
- Bir şəkildən bir neçə çətinlik profili avtomatik hazırlanır; serverdə hər hissə üçün ayrı şəkil faylı saxlanılmır.

| Profil | Sütun × sıra | Hissə |
|---|---:|---:|
| Beginner | 2 × 3 | 6 |
| Easy | 3 × 4 | 12 |
| Normal | 4 × 6 | 24 |
| Hard | 5 × 7 | 35 |
| Expert | 6 × 9 | 54 |
| Master (opsional) | 8 × 12 | 96 |

Çətinlik təkcə hissə sayı deyil: tekstura, kontur, rəng, hissələrin oxşarlığı, başlanğıc permutasiyası və real oyun nəticələri nəzərə alınacaq. Adaptasiya yalnız Relax rejimindədir. Rəsmi nəticə server tərəfindən replay və digər integrity siqnalları ilə yoxlanılır; bu, botlara qarşı mütləq zəmanət deyil.

[Formal oyun qaydaları](docs/game/GAME_RULES.md) · [Referans model](specs/reference-engine.mjs) · [Golden vectors](specs/generator-vectors.json) · [Domain modeli](specs/reference-domain.mjs).

<a id="az-ux"></a>

## <img src="docs/assets/readme/icons/heart.svg" width="24" height="24" alt=""> 03 · UX, dizayn və əlçatanlıq

**Play first. Image first. One finger.** İlk açılışda qeydiyyat, uzun onboarding və reklam əvəzinə hazır lokal puzzle. Üç əsas bölmə: Oyna, Yarış, Profil. Şəkil əsas vizual elementdir. Yumşaq haptic və animasiya, aydın toxunma reaksiyası, yanlış jesti ləğv etmə, sol/sağ əl rahatlığı, sistem light/dark mövzusu, şrift miqyası, reduce motion və RTL dəstəyi.

Klassik rejimdə həyat limiti, cəza və məcburi streak yoxdur. Tamamlanmış şəkil oyunçunun öz qərarı ilə növbəti puzzle-a keçməsindən əvvəl görünür. Reytinqdə əvvəlcə şəxsi mövqe və yaxın rəqiblər göstərilir. Şəxsi şəkil paylaşımı yalnız açıq seçimlə baş verir.

İlkin rəng palitrası: `#101113` Charcoal · `#DAF69B` Soft Lime · `#F5F5EF` Warm White · `#354D36` Forest. Bu README-nin SVG qrafikləri sənədləşdirmə konsepsiyasıdır; final market ikonu deyil.

| Performans hədəfi | Ölçüləcək məqsəd |
|---|---:|
| Soyuq açılış (p75) | ≤ 2 s |
| 60 Hz frame vaxtı (p95) | ≤ 16.7 ms |
| Jest reaksiyası (p95) | ≤ 50 ms |
| Lokal generator (p95) | ≤ 100 ms |
| Crash-free sessiyalar | ≥ 99.9% hədəf |

Bunlar ölçülmüş nəticələr deyil; reference cihaz və release build testləri tələb olunur. Şəkil əsaslı oyunun görmə məhdudiyyətli istifadəçilər üçün əlçatanlığı ayrıca qiymətləndirilməlidir.

[UX spesifikasiyası](docs/ux/UX_SPEC.md) · [Ekran və xəta matrisi](docs/ux/SCREEN_MATRIX.md) · [Performans büdcələri](quality/performance-budgets.json).

<a id="az-platforms"></a>

## <img src="docs/assets/readme/icons/phone.svg" width="24" height="24" alt=""> 04 · Platformalar, dil və hesab

| Platforma | Təyinat |
|---|---|
| iOS / Android | Native mobil oyun, offline progress, push və native reklam inteqrasiyası. |
| Web / PWA | Brauzerdə oynamaq, dəvət linkləri, tətbiqə keçid; ranked web ədaləti təsdiqlənməyənədək ayrıca ola bilər. |
| Admin Web | Rol əsaslı idarəetmə, CMS, reklam, moderasiya, analitika. |

Dil seçimi: əl ilə seçim → dəstəklənən cihaz dilləri → ölkə üzrə ehtiyat dil → ingilis dili. `device_region`, `ad_country`, `ranking_country` fərqli anlayışlardır. GPS və hardware fingerprint tələb edilmir. Ölkəsi etibarlı müəyyən olunmayan istifadəçiyə ölkə-spesifik birbaşa reklam göstərilmir.

Qonaq progressi lokal saxlanılır, online hesab yarandıqda sabit public oyunçu nömrəsi təyin olunur. Hesaba giriş metodu bağlanmadıqda tətbiqin silinməsindən sonra bərpa zəmanətli deyil.

[Identity, geo və localization](docs/product/IDENTITY_GEO.md) · [Competition və leagues](docs/product/COMPETITION.md).

<a id="az-tech"></a>

## <img src="docs/assets/readme/icons/code.svg" width="24" height="24" alt=""> 05 · Texnologiya stack-i

| Təbəqə | Seçilmiş baza |
|---|---|
| Mobile | React Native, Expo, Hermes, Expo Router |
| Rendering / gestures | React Native Skia, Gesture Handler, Reanimated |
| Shared engine | Strict TypeScript, deterministic core, versioned replay |
| State / offline | Zustand, TanStack Query, SQLite, SecureStore, IndexedDB |
| Web / admin | React, Vite, Canvas; Tailwind CSS, shadcn/ui |
| API / edge | Cloudflare Workers, versiyalanmış JSON API |
| Database / auth | Supabase PostgreSQL, Supabase Auth, RLS, RPC |
| Media / processing | Cloudflare R2, CDN, Sharp/libvips, ayrıca Node.js processor |
| Localization | i18next, ICU, BCP47 locale fallback |
| Ads / observability | Native AdMob, PUZIVO Ads, Sentry, razılığa bağlı analitika |
| Engineering | pnpm, Turborepo, GitHub Actions |
| QA | Vitest, fast-check, Playwright, Maestro, pgTAP, k6 |

SDK 58 ilkin namizəddir; dəqiq stabil versiyalar, lisenziyalar, lockfile və native uyğunluq P01-də faktiki build ilə təsdiqlənəcək. Bu cədvəl artıq quraşdırılmış dependency siyahısı deyil.

[Texniki arxitektura](docs/architecture/TECHNICAL_ARCHITECTURE.md) · [Technology matrix](docs/architecture/TECHNOLOGY_MATRIX.md) · [ADR](docs/adr/0001-baseline.md).

<a id="az-arch"></a>

## <img src="docs/assets/readme/icons/server.svg" width="24" height="24" alt=""> 06 · Arxitektura, məlumat bazası və infrastruktur

```mermaid
flowchart TD
  M["iOS / Android"] --> G["Shared deterministic engine"]
  W["Web / PWA"] --> G
  G --> L["SQLite / IndexedDB · offline progress"]
  M --> E["Cloudflare Workers · API"]
  W --> E
  A["Admin Web"] --> E
  E --> D["Supabase · PostgreSQL / Auth"]
  E --> R["R2 · Public & private media"]
  E --> Q["Durable processing jobs"]
  Q --> P["Isolated Node media processor"]
  P --> R
  R --> C["CDN · public assets only"]
  C --> M
  C --> W
```

Lokal oyun şəbəkədən müstəqildir. Reytinq, liqa üzvlüyü, private asset icazələri və reklam büdcəsi server-authoritative olmalıdır. Public və private media ayrı saxlanılır. Ağır şəkil emalı Workers-in məhdud CPU büdcəsinə yerləşdirilmir. İlkin admin batch emalı lokal ola bilər; paylaşılan UGC üçün təhlükəsiz hosted processor release şərtidir.

| Planlaşdırılan ünvan | Funksiya |
|---|---|
| [www.puzivo.me](https://www.puzivo.me) | Rəsmi sayt və veb oyun; apex redirect planı |
| `www.puzivo.me/play/{id}` | Puzzle paylaşımı |
| `www.puzivo.me/join/{code}` | Liqa dəvəti |
| `admin.puzivo.me` | Control Center |
| `api.puzivo.me/v1` | Versiyalanmış API |
| `cdn.puzivo.me` | Public şəkil və media |
| `staging.puzivo.me` | İzolyasiya olunmuş sınaq mühiti |

Ünvanlar planlaşdırılıb, canlı servis kimi təsdiqlənməyib. Pulsuz tariflərdən başlanılır; istifadə, quota, storage, CPU, egress və əməliyyat xərcləri izlənir. Limitlər dəyişə bilər; pullu genişləndirmə yalnız sahibin icazəsi ilə.

[DB və API](docs/architecture/DATA_API.md) · [ERD](docs/architecture/DB_BLUEPRINT.md) · [SQL draft](specs/database/core.sql) · [OpenAPI](contracts/openapi.json) · [State machines](docs/architecture/STATE_MACHINES.md) · [Cost budget](docs/infrastructure/COST_BUDGET.md) · [Runbook](docs/operations/RUNBOOK.md).

<a id="az-ads"></a>

## <img src="docs/assets/readme/icons/ads.svg" width="24" height="24" alt=""> 07 · Monetizasiya və PUZIVO Ads

| Format | Model |
|---|---|
| Birbaşa şəkil reklamı | Admin tərəfindən ölkə, tarix, placement, prioritet, creative, limit və büdcəyə görə idarə olunur. |
| Sponsorlu puzzle | Reklamverənin şəkli könüllü, açıq işarələnmiş puzzle-a çevrilir. |
| Sponsorlu kolleksiya / liqa | Lokal və qlobal tərəfdaşlıq; nəticələrə ödənişli üstünlük vermir. |
| Native AdMob | Uyğun birbaşa sifariş olmadıqda razılıq və yaş siyasətinə əsasən ehtiyat reklam. |

Reklam oyunun içində, ilk sessiyada və rəsmi yarışda göstərilmir. Məcburi klik yoxdur. Bir reklam imkanı maksimum bir reklam; no-fill və timeout oyunu bloklamır. Ölkə uyğunluğu serverdə, büdcə rezervasiyası atomik transaction və ledger ilə idarə edilir. Request, served, viewable, click və sponsor completion ayrı metriklərdir. Reklamverən hesabatları aqreqat səviyyədədir. Web reklam şəbəkəsi AdMob kimi təqdim edilmir.

Admin paneldə media, kampaniya, ölkə, statistik hesabat, pause, kill switch, RBAC/MFA və audit nəzərdə tutulur. Gəlir proqnozu faktiki DAU, eligible inventory, fill rate və eCPM ölçülmədən zəmanət verilən rəqəm deyil.

[Advertising](docs/product/ADVERTISING.md) · [Admin](docs/product/ADMIN.md) · [Media pipeline](docs/product/MEDIA.md).

<a id="az-security"></a>

## <img src="docs/assets/readme/icons/shield.svg" width="24" height="24" alt=""> 08 · Təhlükəsizlik, məxfilik və keyfiyyət

- Least privilege, deny-by-default RLS, server-side authorization, admin MFA, idempotency, audit və maliyyə ledger-i.
- Private şəkillər public kataloqa daxil olmur; karantin, decode limitləri, EXIF/GPS təmizliyi, moderasiya, müddətli signed URL, giriş və silinmə siyasəti.
- Qanuni move replay, sabit ruleset, bir dəfə nəticə təqdim etmə və risk yoxlaması; saxta hesablar və reklam sui-istifadəsinə qarşı limitlər.
- İstifadəçi məlumatlarının minimallaşdırılması, hesab silmə/export, hüquq və lisenziya reyestri, yaş/razılıq qaydaları, market uyğunluğu.
- Git-də secret, signing key, real istifadəçi şəkli, token və production məlumatı saxlanılmır.
- Ayrı mühitlər, backup/restore sınaqları, xərc qoruyucuları, təhlükəsizlik və performans gate-ləri.

Təhlükəsizlik boşluğu üçün [SECURITY.md](SECURITY.md) qaydalarına əməl edin; ictimai issue-də secret və həssas məlumat paylaşmayın. Məxfilik siyasəti və hüquqi uyğunluq release-dən əvvəl ayrıca təsdiqlənməlidir.

[Threat model](docs/security/THREAT_MODEL.md) · [Access matrix](docs/security/ACCESS_MATRIX.md) · [Data lifecycle](docs/security/DATA_LIFECYCLE.md) · [Quality gates](docs/testing/QUALITY.md).

<a id="az-repo"></a>

## <img src="docs/assets/readme/icons/book.svg" width="24" height="24" alt=""> 09 · Repository və mühəndislik idarəetməsi

Repository hazırda Foundation 2.0 mərhələsindədir. Mövcud əsas struktur:

```text
puzivo/
├── AGENTS.md                 # Agent contract
├── PRODUCT_CONSTITUTION.md   # Owner-approved product constraints
├── CODEX_HANDOFF.md          # Implementation entry point
├── PLANS.md                  # Long-horizon execution protocol
├── ROADMAP.md / STATUS.md
├── docs/                     # Product, UX, architecture, security, operations
├── contracts/                # OpenAPI 3.1 baseline
├── specs/                    # Requirements, SQL draft, executable references
├── tasks/                    # Dependency-aware registry
├── quality/                  # Traceability, acceptance, gates, budgets
├── scripts/                  # Foundation validator and Node tests
├── reports/                  # Verification evidence
└── .github/                  # CI and contribution templates
```

| İdarəetmə sənədi | Məqsəd |
|---|---|
| [AGENTS.md](AGENTS.md) / [PLANS.md](PLANS.md) | Agent davranışı və uzunmüddətli icra |
| [PRODUCT_CONSTITUTION.md](PRODUCT_CONSTITUTION.md) | Dəyişməz məhsul tələbləri |
| [ROADMAP.md](ROADMAP.md) / [STATUS.md](STATUS.md) | Mərhələ və real status |
| [Requirements](specs/requirements.json) / [Registry](tasks/registry.json) | Tələb ID-ləri, tapşırıqlar və asılılıqlar |
| [Traceability](quality/TRACEABILITY.md) / [Acceptance](quality/acceptance-tests.json) | Tələb–tapşırıq–test əlaqəsi |
| [Gates](quality/gates.json) / [Quality](docs/testing/QUALITY.md) | Keçid və tamamlanma standartları |
| [CODEX_HANDOFF.md](CODEX_HANDOFF.md) / [P01-001](tasks/P01-001.md) | İlk implementasiya tapşırığı |
| [Documentation index](docs/INDEX.md) | Bütün normativ sənədlər |
| [Foundation audit](docs/audit/FOUNDATION_V2.md) / [Evidence](reports/foundation/2026-12-04.md) | Audit və faktiki sübutlar |
| [Owner decisions](docs/operations/OWNER_DECISIONS.md) | Açıq qərarlar və release bloklayıcıları |

Hədəf monorepo sonrakı mərhələlərdə `apps/mobile`, `apps/web`, `apps/admin`, ortaq `packages/`, `workers/`, `media-worker/`, `supabase/` və infrastruktur konfiqurasiyaları ilə genişlənəcək. Bu qovluqlar hazır tətbiq kimi göstərilmir.

<a id="az-roadmap"></a>

## <img src="docs/assets/readme/icons/roadmap.svg" width="24" height="24" alt=""> 10 · İcra planı və qəbul standartları

| Phase | Mərhələ |
|---|---|
| P00 | Foundation, spesifikasiyalar və agent idarəetməsi |
| P01 | Toolchain, monorepo, stabil dependency, CI/build |
| P02 | Deterministik game engine, generator, replay |
| P03 | İşlək UX prototipi, real cihaz testləri |
| P04 | Design system, localization, RTL |
| P05 | Offline storage, autosave, sync |
| P06 | Database, API, RLS, migrations |
| P07 | Identity, geo, optional account |
| P08 | Media emalı, admin upload, catalog |
| P09 | Official competition və rankings |
| P10 | Private leagues, invite və reactions |
| P11 | Custom photo puzzles və təhlükəsiz paylaşım |
| P12 | Direct ads, ledger, native AdMob |
| P13 | Control Center və biznes analitikası |
| P14 | RED-TEAM, təhlükəsizlik, yük, compliance |
| P15 | Staging, store hazırlığı, təsdiqli release |

G0–G8 gate-ləri sənəd, arxitektura, mühərrik, UX, funksionallıq, təhlükəsizlik, performans, uyğunluq və buraxılış üzrə faktiki sübut tələb edir. Registry-də asılılıqlar tamamlanmadan task `VERIFIED` sayıla bilməz. Təsdiqlənməmiş işlər `NOT_VERIFIED` və ya `BLOCKED` kimi saxlanılır.

<a id="az-start"></a>

## <img src="docs/assets/readme/icons/terminal.svg" width="24" height="24" alt=""> 11 · Developer və Codex üçün başlanğıc

Hazırkı mərhələdə yalnız foundation yoxlamalarını icra etmək mümkündür. Node.js 22+ və Git lazımdır; mobil build üçün gələcək toolchain P01-də müəyyən edilir.

```bash
git clone https://github.com/fuadoglu/puzivo.git
cd puzivo
node scripts/validate-foundation.mjs
node --test scripts/foundation.test.mjs
```

Bu əmrlər server, dependency install, cloud credential və ödəniş tələb etmir. Production tətbiqini başlatmaq üçün komanda hələ mövcud deyil.

**Codex:** [AGENTS.md](AGENTS.md), [PRODUCT_CONSTITUTION.md](PRODUCT_CONSTITUTION.md), [PLANS.md](PLANS.md), [STATUS.md](STATUS.md), [ROADMAP.md](ROADMAP.md) və [CODEX_HANDOFF.md](CODEX_HANDOFF.md) oxunsun. [P01-001](tasks/P01-001.md) ilə başlasın, sonra registry üzrə asılılığı hazır tapşırıqları icra etsin. Hər dəyişiklik üçün real test, RED-TEAM, sübut, ADR və status yenilənməsi tələb olunur. Pullu xidmət və production release sahibin icazəsi olmadan icra edilmir.

<a id="az-contact"></a>

## <img src="docs/assets/readme/icons/mail.svg" width="24" height="24" alt=""> 12 · Əlaqə və hüquqlar

| Kanal | Ünvan |
|---|---|
| Rəsmi sayt | [www.puzivo.me](https://www.puzivo.me) |
| Dəstək / biznes əlaqəsi | [support@puzivo.me](mailto:support@puzivo.me) |
| Repository | [fuadoglu/puzivo](https://github.com/fuadoglu/puzivo) |
| Texniki iştirak | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Təhlükəsizlik | [SECURITY.md](SECURITY.md) |

Domen və e-mail layihə üçün təyin edilmiş ünvanlardır; hazırda işləmələri ayrıca təsdiqlənməyib. Repository-də açıq mənbə lisenziyası hələ müəyyən edilməyib; public görünüş avtomatik istifadəyə, yaymağa və ya kommersiya lisenziyasına icazə vermir. PUZIVO brendi və şəkil hüquqları ayrıca hüquqi təsdiq tələb edir.

[↑ Azərbaycan bölməsinin əvvəlinə](#az) · [English version](#en)

---

<a id="en"></a>

# English

**PUZIVO** is a global, portrait-first mobile and web picture puzzle platform designed for effortless one-finger play, relaxation, personal progress, and friendly competition across languages and countries.

Its objective is to combine an exceptionally simple interaction model with meaningful social experiences and a sustainable, privacy-conscious advertising business.

**Relax. Connect. Compete.**

**Contents:** [Product](#en-product) · [Gameplay](#en-game) · [UX](#en-ux) · [Platforms](#en-platforms) · [Technology](#en-tech) · [Architecture](#en-arch) · [Advertising](#en-ads) · [Security](#en-security) · [Repository](#en-repo) · [Roadmap](#en-roadmap) · [Getting started](#en-start) · [Contact](#en-contact)

<a id="en-product"></a>

## <img src="docs/assets/readme/icons/layers.svg" width="24" height="24" alt=""> 01 · Product and planned capabilities

| Module | Planned release capability |
|---|---|
| <img src="docs/assets/readme/icons/play.svg" width="24" height="24" alt=""> **Relax** | Unlimited puzzle configurations, untimed play without failure penalties, adaptive difficulty, hints, preview, undo and personal gallery. |
| <img src="docs/assets/readme/icons/trophy.svg" width="24" height="24" alt=""> **Compete** | Official daily challenges with frozen images, seeds and rules; global, country and regional leaderboards, weekly/monthly results and personal bests. |
| <img src="docs/assets/readme/icons/users.svg" width="24" height="24" alt=""> **Leagues** | Create private leagues, choose name and cadence, invite friends, manage membership and season standings; public discovery is deferred. |
| <img src="docs/assets/readme/icons/image.svg" width="24" height="24" alt=""> **Create** | Make a local puzzle from a personal photo, explicitly opt in to private upload and invite-only sharing, play shared challenges in a browser. |
| <img src="docs/assets/readme/icons/globe.svg" width="24" height="24" alt=""> **Global** | 30+ planned locales, automatic device language, country fallback, manual override, RTL, separate ranking and ad geography. |
| <img src="docs/assets/readme/icons/offline.svg" width="24" height="24" alt=""> **Offline** | Play without internet, bundled 20–30 licensed starter images, local progress and automatic resume; idempotent sync when connected. |
| <img src="docs/assets/readme/icons/heart.svg" width="24" height="24" alt=""> **Identity** | No forced registration; offline local UUID, permanent online player number, optional nickname and Apple/Google/email account protection. |
| <img src="docs/assets/readme/icons/settings.svg" width="24" height="24" alt=""> **Control Center** | Bulk image uploads, crop, generated difficulty profiles, collections, moderation, rankings, campaigns, country analytics and audit. |
| <img src="docs/assets/readme/icons/ads.svg" width="24" height="24" alt=""> **PUZIVO Ads** | Country-targeted direct image advertising, optional sponsored puzzles/collections/leagues and native AdMob fallback. |

Real-time duels, open chat, virtual currencies, paid ranking advantages, public photo feeds and advertiser self-service are deferred. User-generated sharing, advertising and online competition require applicable security, audience and compliance gates before activation.

See [product specification](docs/product/PRODUCT_SPEC.md) and [constitution](PRODUCT_CONSTITUTION.md).

<a id="en-game"></a>

## <img src="docs/assets/readme/icons/play.svg" width="24" height="24" alt=""> 02 · Gameplay and automatic generation

- Every board is **portrait**. A 2:3 aspect ratio is the design baseline, subject to real-device validation.
- One-finger drag-and-swap and tap-and-swap; seams disappear between correctly adjacent tiles. Connected pieces are never permanently locked.
- Any two individual tiles can be exchanged. Group moves are atomic and legal only for valid, disjoint target footprints; invalid moves do not change state.
- Frozen image version, crop, grid, seed, generator and ruleset produce the same puzzle. Official challenges never change these parameters mid-competition.
- One image generates multiple difficulty profiles without storing each tile as a separate server asset.

| Profile | Columns × rows | Pieces |
|---|---:|---:|
| Beginner | 2 × 3 | 6 |
| Easy | 3 × 4 | 12 |
| Normal | 4 × 6 | 24 |
| Hard | 5 × 7 | 35 |
| Expert | 6 × 9 | 54 |
| Master (optional) | 8 × 12 | 96 |

Difficulty considers tile similarity, edges, texture, color, initial permutation and measured player outcomes, not only piece count. Adaptation applies to Relax only. Ranked results require server-side replay and integrity checks; these do not prove human play or guarantee bot prevention.

[Formal rules](docs/game/GAME_RULES.md) · [Reference model](specs/reference-engine.mjs) · [Golden vectors](specs/generator-vectors.json) · [Domain reference](specs/reference-domain.mjs).

<a id="en-ux"></a>

## <img src="docs/assets/readme/icons/heart.svg" width="24" height="24" alt=""> 03 · UX, design and accessibility

**Play first. Image first. One finger.** The first launch opens a bundled puzzle instead of requiring signup, lengthy onboarding or an ad. Three primary destinations: Play, Compete, Profile. Images dominate the interface; subtle haptics, responsive feedback, cancellation, left/right hand comfort, system light/dark mode, scalable text, reduced motion and RTL are design requirements.

No life limits, punishment or compulsory streaks in Relax. Completion reveals the image before the player voluntarily advances. Rankings prioritize personal position and nearby competitors. Personal photos are shared only through explicit user action.

Initial palette: `#101113` Charcoal · `#DAF69B` Soft Lime · `#F5F5EF` Warm White · `#354D36` Forest. README SVG graphics are documentation concepts, not final store branding.

| Performance budget | Target |
|---|---:|
| Cold start (p75) | ≤ 2 s |
| 60 Hz frame time (p95) | ≤ 16.7 ms |
| Gesture feedback (p95) | ≤ 50 ms |
| Local generator (p95) | ≤ 100 ms |
| Crash-free sessions | ≥ 99.9% target |

These are unmeasured targets requiring release-build and real-device evidence. Accessibility for people with visual impairments needs dedicated design and testing.

[UX specification](docs/ux/UX_SPEC.md) · [Screen/failure matrix](docs/ux/SCREEN_MATRIX.md) · [Performance budgets](quality/performance-budgets.json).

<a id="en-platforms"></a>

## <img src="docs/assets/readme/icons/phone.svg" width="24" height="24" alt=""> 04 · Platforms, localization and identity

| Platform | Purpose |
|---|---|
| iOS / Android | Native game, offline progress, push and native advertising integration. |
| Web / PWA | Browser play, invitation links and app entry; ranked web may be separated until fairness is validated. |
| Admin Web | Role-based control, CMS, advertising, moderation and analytics. |

Locale resolution: manual selection → supported device languages → country fallback → English. Device region, current ad country and ranking country remain independent. No GPS or hardware fingerprint is required. Unknown or unreliable country information means no country-specific direct ad.

Guest progress is stored locally; a permanent public player number is allocated online. Unlinked guest progress cannot be guaranteed recoverable after uninstall.

[Identity, geo and localization](docs/product/IDENTITY_GEO.md) · [Competition and leagues](docs/product/COMPETITION.md).

<a id="en-tech"></a>

## <img src="docs/assets/readme/icons/code.svg" width="24" height="24" alt=""> 05 · Technology stack

| Layer | Selected baseline |
|---|---|
| Mobile | React Native, Expo, Hermes, Expo Router |
| Rendering / gestures | React Native Skia, Gesture Handler, Reanimated |
| Shared engine | Strict TypeScript, deterministic core, versioned replay |
| State / offline | Zustand, TanStack Query, SQLite, SecureStore, IndexedDB |
| Web / admin | React, Vite, Canvas; Tailwind CSS, shadcn/ui |
| API / edge | Cloudflare Workers, versioned JSON API |
| Database / auth | Supabase PostgreSQL, Supabase Auth, RLS, RPC |
| Media / processing | Cloudflare R2, CDN, Sharp/libvips, isolated Node.js processor |
| Localization | i18next, ICU, BCP47 locale fallback |
| Ads / observability | Native AdMob, PUZIVO Ads, Sentry, consent-gated analytics |
| Engineering | pnpm, Turborepo, GitHub Actions |
| QA | Vitest, fast-check, Playwright, Maestro, pgTAP, k6 |

SDK 58 is the initial candidate. Exact stable dependencies, licensing, lockfile and native compatibility require P01 verification and actual builds. This is not an installed dependency inventory.

[Technical architecture](docs/architecture/TECHNICAL_ARCHITECTURE.md) · [Technology matrix](docs/architecture/TECHNOLOGY_MATRIX.md) · [ADR](docs/adr/0001-baseline.md).

<a id="en-arch"></a>

## <img src="docs/assets/readme/icons/server.svg" width="24" height="24" alt=""> 06 · Architecture, database and infrastructure

The [architecture diagram above](#az-arch) shows the planned system: a shared deterministic engine and independent offline state, a thin Cloudflare edge API, Supabase as the authoritative data source, R2 media storage, public CDN and isolated media processing. The browser and native clients share rules, not necessarily renderers.

Rankings, membership, private asset authorization and campaign accounting are server-authoritative. Private assets never enter the public CDN cache. Heavy media processing must not be assumed to fit the Workers CPU budget. Local admin batch processing is the initial option; secure hosted UGC processing is a release blocker for sharing.

| Planned address | Purpose |
|---|---|
| [www.puzivo.me](https://www.puzivo.me) | Official website and browser game; planned apex redirect |
| `www.puzivo.me/play/{id}` | Puzzle sharing |
| `www.puzivo.me/join/{code}` | League invitations |
| `admin.puzivo.me` | Control Center |
| `api.puzivo.me/v1` | Versioned API |
| `cdn.puzivo.me` | Public images and media |
| `staging.puzivo.me` | Isolated test environment |

These are planned routes, not verified live services. Free-tier-first infrastructure tracks quotas, storage, CPU, egress and operation costs; provider limits can change. Paid upgrades require owner authorization.

[Data/API spec](docs/architecture/DATA_API.md) · [ERD](docs/architecture/DB_BLUEPRINT.md) · [SQL draft](specs/database/core.sql) · [OpenAPI](contracts/openapi.json) · [State machines](docs/architecture/STATE_MACHINES.md) · [Cost budget](docs/infrastructure/COST_BUDGET.md) · [Runbook](docs/operations/RUNBOOK.md).

<a id="en-ads"></a>

## <img src="docs/assets/readme/icons/ads.svg" width="24" height="24" alt=""> 07 · Monetization and PUZIVO Ads

| Format | Model |
|---|---|
| Direct image ad | Admin-managed country targeting, dates, placement, priority, creative, caps and budgets. |
| Sponsored puzzle | Explicitly labeled, optional puzzle created from an approved advertiser image. |
| Sponsored collection / league | Local or global partnerships without paid competitive advantages. |
| Native AdMob | Consent- and audience-policy-aware fallback if no eligible direct campaign is available. |

No ads during gameplay, the first session or official competition. No forced clicks. One opportunity means at most one ad; no-fill or timeout never blocks play. Trusted geography, atomic budget reservations, ledger settlement and event deduplication are required. Requests, served ads, viewable impressions, clicks and sponsored completions are separate metrics. Reports are aggregated. Web ad networks are not described as AdMob.

The planned admin supports media, campaigns, country analytics, pausing, kill switches, RBAC/MFA and audit. Revenue is not guaranteed without measured DAU, eligible inventory, fill rate and eCPM.

[Advertising](docs/product/ADVERTISING.md) · [Admin](docs/product/ADMIN.md) · [Media pipeline](docs/product/MEDIA.md).

<a id="en-security"></a>

## <img src="docs/assets/readme/icons/shield.svg" width="24" height="24" alt=""> 08 · Security, privacy and quality

- Least privilege, deny-by-default RLS, server-side authorization, admin MFA, idempotency, audit and financial ledger integrity.
- Private photos excluded from the public catalog; quarantine, decoding limits, EXIF/GPS removal, moderation, signed access and deletion lifecycle.
- Legal move replay, frozen rulesets, one-time submissions and risk review; abuse prevention for accounts, advertising and invitations.
- Data minimization, account deletion/export, rights provenance, age and consent policy, store compliance.
- No secrets, signing keys, real user photos, tokens or production data in Git.
- Environment separation, backup/restore evidence, cost controls and security/performance gates.

Follow [SECURITY.md](SECURITY.md) for vulnerability reporting; never publish credentials or sensitive evidence in a public issue. Privacy policy and legal compliance require separate approval before launch.

[Threat model](docs/security/THREAT_MODEL.md) · [Access matrix](docs/security/ACCESS_MATRIX.md) · [Data lifecycle](docs/security/DATA_LIFECYCLE.md) · [Quality gates](docs/testing/QUALITY.md).

<a id="en-repo"></a>

## <img src="docs/assets/readme/icons/book.svg" width="24" height="24" alt=""> 09 · Repository and engineering governance

Foundation 2.0 is the current documented baseline. The [repository tree above](#az-repo) distinguishes existing specifications and executable foundation checks from future production packages.

| Governing artifact | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) / [PLANS.md](PLANS.md) | Agent contract and long-horizon plans |
| [PRODUCT_CONSTITUTION.md](PRODUCT_CONSTITUTION.md) | Owner-approved product constraints |
| [ROADMAP.md](ROADMAP.md) / [STATUS.md](STATUS.md) | Phases and actual status |
| [Requirements](specs/requirements.json) / [Registry](tasks/registry.json) | Requirement IDs, tasks and dependencies |
| [Traceability](quality/TRACEABILITY.md) / [Acceptance](quality/acceptance-tests.json) | Requirement–task–test mapping |
| [Gates](quality/gates.json) / [Quality](docs/testing/QUALITY.md) | Verification and completion standards |
| [CODEX_HANDOFF.md](CODEX_HANDOFF.md) / [P01-001](tasks/P01-001.md) | Implementation entry point |
| [Documentation index](docs/INDEX.md) | Normative specifications |
| [Foundation audit](docs/audit/FOUNDATION_V2.md) / [Evidence](reports/foundation/2026-12-04.md) | Audit and actual evidence |
| [Owner decisions](docs/operations/OWNER_DECISIONS.md) | Outstanding decisions and release blockers |

The target monorepo will grow into `apps/mobile`, `apps/web`, `apps/admin`, shared `packages/`, `workers/`, `media-worker/`, `supabase/` and infrastructure configuration. These are planned modules, not existing production apps.

<a id="en-roadmap"></a>

## <img src="docs/assets/readme/icons/roadmap.svg" width="24" height="24" alt=""> 10 · Roadmap and acceptance standards

| Phase | Milestone |
|---|---|
| P00 | Foundation, specifications and agent governance |
| P01 | Toolchain, monorepo, stable dependencies, CI/build |
| P02 | Deterministic engine, generator and replay |
| P03 | Playable UX prototype, real-device tests |
| P04 | Design system, localization and RTL |
| P05 | Offline storage, autosave and sync |
| P06 | Database, API, RLS and migrations |
| P07 | Identity, geography and optional accounts |
| P08 | Media processing, admin upload and catalog |
| P09 | Official competition and rankings |
| P10 | Private leagues, invitations and reactions |
| P11 | Custom photo puzzles and secure sharing |
| P12 | Direct ads, ledger and native AdMob |
| P13 | Control Center and business analytics |
| P14 | RED-TEAM, security, load and compliance |
| P15 | Staging, store readiness and approved release |

G0–G8 require actual evidence for specifications, architecture, engine, UX, functionality, security, performance, compliance and release. A task cannot be `VERIFIED` before its dependencies and acceptance checks. Unverified or blocked work stays explicitly labeled.

<a id="en-start"></a>

## <img src="docs/assets/readme/icons/terminal.svg" width="24" height="24" alt=""> 11 · Getting started — developers and Codex

At this phase, only the foundation checks are executable. Git and Node.js 22+ are required; the mobile toolchain will be pinned in P01.

```bash
git clone https://github.com/fuadoglu/puzivo.git
cd puzivo
node scripts/validate-foundation.mjs
node --test scripts/foundation.test.mjs
```

The checks require no dependency installation, server credentials or paid infrastructure. There is not yet a command to launch the production app.

**Codex:** read [AGENTS.md](AGENTS.md), [PRODUCT_CONSTITUTION.md](PRODUCT_CONSTITUTION.md), [PLANS.md](PLANS.md), [STATUS.md](STATUS.md), [ROADMAP.md](ROADMAP.md) and [CODEX_HANDOFF.md](CODEX_HANDOFF.md). Start with [P01-001](tasks/P01-001.md), then take dependency-ready tasks from the registry. Every change requires applicable tests, red-team review, evidence, ADR and status updates. No paid provisioning or production release without owner approval.

<a id="en-contact"></a>

## <img src="docs/assets/readme/icons/mail.svg" width="24" height="24" alt=""> 12 · Contact and rights

| Channel | Address |
|---|---|
| Official website | [www.puzivo.me](https://www.puzivo.me) |
| Support / business inquiries | [support@puzivo.me](mailto:support@puzivo.me) |
| Repository | [fuadoglu/puzivo](https://github.com/fuadoglu/puzivo) |
| Engineering contributions | [CONTRIBUTING.md](CONTRIBUTING.md) |
| Security reporting | [SECURITY.md](SECURITY.md) |

Website and email are designated project contacts; their current availability is unverified. No open-source license has been selected in this repository; public visibility is not a blanket grant of reuse, redistribution or commercial rights. PUZIVO branding and image rights require applicable legal clearance.

[↑ Back to English](#en) · [Azərbaycan dili](#az)

---

<div align="center">

<strong>PUZIVO</strong> · Relax. Connect. Compete.

<a href="https://www.puzivo.me">www.puzivo.me</a> · <a href="mailto:support@puzivo.me">support@puzivo.me</a>

<sub>Built on simplicity, fairness, privacy and measurable engineering quality.</sub>

</div>
