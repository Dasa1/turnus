# SOTA SaaS Architecture for Croatian Scheduling and Turnus Management App

## 0. Document Purpose

Ovaj dokument je finalni objedinjeni handoff za development i product/design tim. Cilj nije opisati “sve što bi aplikacija jednog dana mogla biti”, nego jasno definirati što gradimo prvo, kako postaviti skalabilne temelje i gdje namjerno ne širimo scope.

Proizvod se gradi kao **Croatia-first, turnus-first, automation-first scheduling SaaS**.

Glavna ideja:

> Skalabilna jezgra, uski MVP, brzo testiranje sa stvarnim korisnicima, daljnji razvoj na temelju feedbacka.

---

## 1. Executive Summary

Ne gradimo generički HR sustav, payroll alat ni enterprise workforce suite. Gradimo web aplikaciju koja planerima omogućuje brzo i jednostavno automatsko kreiranje rasporeda, posebno za turnuse, a zaposlenicima daje ekstremno jednostavan prikaz vlastitog rasporeda.

Finalna product teza:

> Pametniji Excel za hrvatske rasporede, smjene i turnuse — s automatskim generiranjem, upozorenjima prema konfiguriranim pravilima i jednostavnom objavom zaposlenicima.

MVP mora dokazati tri stvari:

1. Planer može brže napraviti raspored nego u Excelu.
2. Sustav može automatski generirati upotrebljiv nacrt rasporeda.
3. Zaposlenik može bez objašnjenja vidjeti kada radi.

Aplikacija mora biti **compliance-aware**, ali ne smije tvrditi da daje pravni savjet. Ispravna formulacija je:

> Raspored nema pronađenih konflikata prema trenutno konfiguriranim pravilima.

Neispravna formulacija je:

> Raspored je zakonski ispravan.

---

## 2. Core Product Principles

### 2.1 Jednostavnost ispred kompleksnosti

Sva kompleksnost mora živjeti u engineu, pravilima i bazi, a ne u korisničkom sučelju.

Za planera aplikacija mora djelovati kao:

> Excel, ali pametniji, sigurniji i automatiziran.

Za zaposlenika aplikacija mora djelovati kao:

> Moj osobni raspored.

### 2.2 Automatsko kreiranje, ali planer ostaje u kontroli

Sustav predlaže, generira i upozorava. Planer odlučuje, popravlja, overridea i objavljuje.

Engine ne smije biti crna kutija. Svaki generirani raspored mora biti:

- predvidljiv
- objašnjiv
- auditabilan
- ručno popravljiv
- djelomično regenerabilan

### 2.3 Turnusi su core feature

Turnusi nisu dodatni “repeat schedule” hack. Oni su centralni objekt proizvoda.

MVP mora podržati:

- 12/24
- 12/48
- 24/48
- 2 jutro / 2 popodne / 2 noć / 2 slobodno
- 4 rada / 2 slobodno
- 7 rada / 7 slobodno
- custom cikluse
- rotacijske grupe
- offsete po grupama
- odsutnosti unutar ciklusa
- ručne overridee

### 2.4 Skalabilna jezgra, uski MVP

Od početka pravilno modelirati:

- organizacije / tenant model
- zaposlenike
- smjene
- turnuse
- rasporede i verzije rasporeda
- odsutnosti
- pravila
- konflikte
- overridee
- audit log

Ali MVP ne smije pokušati riješiti:

- payroll
- sve kolektivne ugovore
- više država
- AI optimizaciju
- duboki HR
- evidenciju radnog vremena kao puni TA sustav
- native mobile app

---

## 3. Recommended Initial Market Focus

### 3.1 Preporučeni prvi vertikalni fokus

Najbolji prvi fokus za Hrvatsku:

**Privatna zaštita i srodne 24/7 facility/service operacije.**

Zašto:

- turnusi su stvarni i česti
- noćni rad je uobičajen
- rad vikendom i blagdanom je uobičajen
- više lokacija je uobičajeno
- Excel brzo postaje neodrživ
- compliance i audit imaju realnu vrijednost
- sales cycle je realniji nego u velikim javnim sustavima

### 3.2 Sekundarni vertikalni predlošci

Nakon validacije:

- tehnički servisi i dežurstva
- ugostiteljstvo
- trgovina
- logistika
- zdravstvo
- hoteli
- call centri

### 3.3 Zašto ne krenuti horizontalno

Horizontalni SaaS zvuči veće, ali za MVP je opasan jer zahtijeva previše pravila, jezika, predložaka i edge caseova. Bolje je krenuti s jednim bolnim use caseom i kasnije širiti preko industrijskih templatea.

---

## 4. Product Positioning

### 4.1 Jednostavna formulacija

**Rasporedi i turnusi bez Excel kaosa.**

### 4.2 Preciznija SaaS formulacija

**Aplikacija za automatsko kreiranje rasporeda, turnusa i smjena za hrvatske timove.**

### 4.3 Diferencijatori

- Croatia-first ruleset
- turnus wizard
- automatsko generiranje nacrta rasporeda
- jasni konflikti i upozorenja
- employee mobile view
- draft/published model
- audit log
- partial regeneration
- skalabilna SaaS arhitektura

---

## 5. Recommended Technology Stack

## 5.1 Final MVP stack

| Sloj | Preporuka | Zašto |
|---|---|---|
| Frontend / full-stack app | Next.js + TypeScript | Najbrži put do kvalitetne SaaS aplikacije, jak React ekosustav, dobar fit za Vercel |
| Baza | PostgreSQL | Relacijski podaci, constrainti, audit, schedule versioning, ruleset versioning |
| Backend access | Drizzle ORM | Lagano, tipizirano, blisko SQL-u, bolje za kompleksne queryje od težeg ORM-a |
| Auth | Supabase Auth ili Better Auth/Auth.js | Supabase ubrzava MVP; ako se želi manje vendor lock-ina, Auth.js/Better Auth |
| Hosting appa | Vercel | Brz deployment, preview environmenti, odličan DX |
| Database hosting | Supabase Postgres ili Neon | Free-first/low-cost start, lako nadogradivo |
| Jobs | Trigger.dev ili pg-boss | Generiranje rasporeda, exporti i notifikacije ne smiju ovisiti o request lifecycleu |
| UI | Tailwind + shadcn/ui | Brz development, konzistentan design system, dobar SaaS baseline |
| Forms/validation | React Hook Form + Zod | Stabilne forme, tipizirana validacija |
| Data fetching | TanStack Query | Optimistic UI, cache, server state |
| Drag & drop | dnd-kit | Fleksibilan DnD za calendar grid |
| Calendar/grid | Custom grid | Potrebna je specifična UX kontrola, turnusi, konflikti, virtualizacija |
| Monitoring | Sentry | Error tracking i performance u MVP-u |
| Email | Resend / Postmark / Brevo | Objave rasporeda i osnovne notifikacije |

### 5.2 Zašto Next.js

Ovo nije content web nego interaktivna aplikacija s:

- loginom
- rolama
- drag & dropom
- kalendarom
- automatskim generiranjem
- validacijom konflikata
- employee portalom
- exportima
- background jobovima

Astro nije optimalan za core aplikaciju. Next.js je bolji izbor za SaaS app.

### 5.3 Supabase vs Neon

| Opcija | Prednosti | Rizici | Preporuka |
|---|---|---|---|
| Supabase | Auth, Postgres, RLS, Realtime, Storage, brz MVP | Vendor ergonomija, treba disciplina oko RLS-a | Najbrži MVP |
| Neon | Čisti serverless Postgres, branching, manje opinionated | Treba posebno auth/realtime/storage | Dobra alternativa za veću kontrolu |

Preporuka:

- Za najbrži MVP: **Supabase**
- Za veću dugoročnu kontrolu: **Neon + custom auth**

### 5.4 Što izbjegavati u MVP-u

- Firebase/Firestore kao source of truth
- preuranjeni OR-Tools solver kao glavna logika
- microservices od prvog dana
- custom calendar library bez razloga
- native mobile app
- payroll integracije
- prekompleksni rule builder

---

## 6. Architecture Decision Record

### ADR-001: Relacijska baza kao source of truth

**Odluka:** PostgreSQL je primarna baza.

**Razlog:** rasporedi, turnusi, odsutnosti, pravila, konflikti i audit log su izrazito relacijski.

### ADR-002: Deterministički generator prije optimizacijskog solvera

**Odluka:** MVP koristi deterministički heuristički scheduling engine u TypeScriptu.

**Razlog:** većina početnih use caseova temelji se na predvidljivim turnusima i pravilima. OR-Tools/Timefold uvodi se tek kada korisnički feedback pokaže potrebu.

### ADR-003: Rules engine je odvojen od scheduling enginea

**Odluka:** scheduling engine generira nacrt, rules engine validira nacrt.

**Razlog:** odvajanje omogućuje ručne izmjene, ponovno validiranje i kasnije dodavanje novih pravila bez promjene generatora.

### ADR-004: Draft/Published model je obavezan

**Odluka:** raspored ima verzije i status.

Statusi:

- Draft
- Published
- Changed after publish
- Archived

**Razlog:** korisnik mora uvijek znati što je nacrt, što je objavljeno i što je promijenjeno nakon objave.

### ADR-005: Multi-tenant od početka

**Odluka:** svaki tenant ima `organization_id`, a baza koristi tenant izolaciju.

**Razlog:** proizvod se razvija kao SaaS od prvog dana, čak i ako prvi pilot ima jednu organizaciju.

---

## 7. Database Architecture

## 7.1 Core entiteti

```text
Organization
Workspace / Location
User
Membership
Employee
EmployeeContract
Team
Skill
EmployeeSkill
ShiftType
CoverageTemplate
SchedulePeriod
ScheduleVersion
ShiftSlot
ShiftAssignment
Absence
AvailabilityWindow
RotationTemplate
RotationStep
RotationGroup
RotationMembership
RotationException
Ruleset
RulesetVersion
Rule
ValidationRun
RuleViolation
Override
GenerationRun
AssignmentDecision
AuditEvent
```

## 7.2 Minimalni MVP entiteti

Za prvi MVP dovoljno je implementirati:

```text
Organization
User
Membership
Employee
Team
Location
ShiftType
SchedulePeriod
ScheduleVersion
ShiftAssignment
Absence
RotationTemplate
RotationStep
RotationGroup
RotationMembership
RulesetVersion
RuleViolation
Override
GenerationRun
AuditEvent
```

## 7.3 Tenant model

Svaki tenant-owned entitet mora imati:

```text
organization_id
```

Obavezno tenant-owned:

- employees
- teams
- locations
- shift_types
- schedules
- assignments
- absences
- rotations
- rulesets
- audit_events

## 7.4 Schedule model

```text
SchedulePeriod
- id
- organization_id
- period_start
- period_end
- name
- status

ScheduleVersion
- id
- schedule_period_id
- version_number
- status: DRAFT | PUBLISHED | CHANGED | ARCHIVED
- parent_version_id
- generated_by_run_id
- published_at
- published_by
```

Zašto ovako:

- draft se može mijenjati
- published snapshot ostaje dokaz što je objavljeno
- kasnije izmjene su vidljive
- export je vezan uz verziju
- audit log ima smisla

## 7.5 ShiftAssignment model

```text
ShiftAssignment
- id
- organization_id
- schedule_version_id
- employee_id
- shift_type_id
- location_id
- team_id
- local_date
- starts_at_utc
- ends_at_utc
- source: MANUAL | GENERATED | ROTATION | IMPORTED
- source_ref_id
- locked
- published_snapshot_json
- created_at
- updated_at
```

Važno:

- za prikaz se koristi lokalni datum
- za validaciju se koriste UTC datumi
- overnight smjene moraju imati točan kraj u sljedećem danu
- zaključane smjene se ne mijenjaju kod regeneriranja

---

## 8. Turnus & Rotation Model

## 8.1 Zašto turnus mora biti first-class model

Loš model:

```text
repeat shift every X days
```

Dobar model:

```text
RotationTemplate + RotationSteps + RotationGroups + Memberships + Exceptions
```

## 8.2 RotationTemplate

```text
RotationTemplate
- id
- organization_id
- name
- description
- cycle_length_days
- is_active
```

Primjeri:

- 12/24/12/48
- 24/48
- 2J/2P/2N/2S
- 4 rada / 2 slobodno
- 7 rada / 7 slobodno

## 8.3 RotationStep

```text
RotationStep
- id
- rotation_template_id
- day_index
- shift_type_id nullable
- is_day_off
- label
```

Primjer 12/24/12/48:

| day_index | korak |
|---:|---|
| 0 | Dnevna 07:00–19:00 |
| 1 | Slobodno |
| 2 | Noćna 19:00–07:00 |
| 3 | Slobodno |

## 8.4 RotationGroup

```text
RotationGroup
- id
- organization_id
- rotation_template_id
- name
- offset_days
```

Primjer:

- Grupa A offset 0
- Grupa B offset 1
- Grupa C offset 2
- Grupa D offset 3

## 8.5 RotationMembership

```text
RotationMembership
- id
- employee_id
- rotation_group_id
- starts_on
- ends_on nullable
```

## 8.6 RotationException

```text
RotationException
- id
- employee_id
- starts_on
- ends_on
- type: ABSENCE | MANUAL_OVERRIDE | PAUSE | RESTART
- resume_mode: CONTINUE_ORIGINAL_CYCLE | RESTART_ON_RETURN
- note
```

## 8.7 MVP resume modes

MVP podržava samo:

1. **Nastavi originalni ciklus**
2. **Restartaj ciklus na povratku**

Ne podržavati odmah:

- pomak cijele grupe
- kompleksno rebalansiranje turnusa
- automatsku zamjenu iz odsutnosti

---

## 9. Scheduling Engine

## 9.1 MVP engine cilj

Engine ne mora proizvesti savršen raspored. Mora proizvesti upotrebljiv nacrt koji planer može brzo popraviti i objaviti.

## 9.2 Generiranje u tri faze

### Faza 1: Expansion

Input:

- period
- zaposlenici
- shift types
- turnus templates
- rotation groups
- memberships
- absences
- locked shifts

Output:

- draft assignments

### Faza 2: Filling

Za nepokrivene smjene engine bira kandidata prema:

- dostupnosti
- odsutnostima
- potrebnoj lokaciji
- timu
- vještinama
- postojećim satima
- odmorima
- noćnim smjenama
- fairness scoreu

### Faza 3: Validation

Rules engine prolazi cijeli nacrt i generira:

- hard errors
- conditional blockers
- warnings
- info flags

## 9.3 Deterministički generator

Generator mora biti deterministički.

To znači:

```text
isti input + isti seed = isti output
```

Razlog:

- lakše testiranje
- lakše objašnjenje
- lakši support
- lakši audit

## 9.4 Partial regeneration

Planer mora moći:

- zaključati smjene
- označiti raspon dana
- označiti tim/lokaciju
- regenerirati samo taj dio

Primjer:

> Regeneriraj samo noćne smjene za Objekt A od 10. do 20. lipnja, ali ne diraj zaključane smjene.

## 9.5 Assignment explanation

Za svaku automatsku dodjelu spremiti:

```text
AssignmentDecision
- generation_run_id
- assignment_id
- selected_employee_id
- candidate_count
- rejected_candidates_json
- score_breakdown_json
- explanation_text
```

Primjer objašnjenja:

> Ana je dodijeljena jer je dostupna, nije na odsutnosti, ima najmanje sati ovaj tjedan i zadovoljava minimalni odmor nakon prethodne smjene.

---

## 10. Rules & Compliance Engine

## 10.1 Product posture

Sustav je compliance-aware, ne legal advisor.

UI tekst:

> Aplikacija provjerava raspored prema konfiguriranim pravilima. Ne predstavlja pravni savjet.

## 10.2 Ruleset slojevi

```text
Country ruleset: HR Core
Industry overlay: zaštita / trgovina / ugostiteljstvo / zdravstvo
Organization overlay: interna pravila tvrtke
Location overlay: pravila lokacije
```

## 10.3 RulesetVersion

```text
RulesetVersion
- id
- ruleset_id
- version_code
- effective_from
- effective_to
- is_active
```

Svaki validation run mora imati:

```text
ruleset_version_id
```

## 10.4 Severity model

| Severity | Značenje | Objavljivanje | Override |
|---|---|---|---|
| ERROR | očito nevaljan raspored | blokirano | samo admin override ako je dopušteno |
| CONDITIONAL_BLOCKER | treba obrazloženje ili dodatni uvjet | blokirano dok se ne riješi | da, uz razlog |
| WARNING | rizik ili nepoželjno stanje | dopušteno | da |
| INFO | informativna oznaka | dopušteno | nije potrebno |

## 10.5 MVP Croatia ruleset

MVP ne smije pokušati pokriti sva pravna tumačenja. Mora pokriti osnovne strojno provjerljive slučajeve.

### Obavezno u MVP-u

| Pravilo | Tip | MVP ponašanje |
|---|---|---|
| Preklapanje smjena | ERROR | blokira spremanje/objavu |
| Smjena tijekom odobrene odsutnosti | ERROR | blokira spremanje/objavu |
| Nedovoljan dnevni odmor | CONDITIONAL_BLOCKER | traži popravak ili override |
| Previše sati u tjednu prema ugovoru | WARNING / CONDITIONAL | ovisi o pravilima org-a |
| Uzastopni noćni rad iznad konfiguriranog limita | WARNING / CONDITIONAL | ovisi o rulesetu |
| Nedostaje minimalna pokrivenost smjene | ERROR | blokira objavu ako je coverage obavezan |
| Nedostaje potrebna vještina/licenca | ERROR | blokira objavu |
| Promjena rasporeda unutar notice windowa | CONDITIONAL | traži razlog |
| Maloljetnik u noćnoj/prekovremenoj smjeni | ERROR | ako se maloljetnici podrže |

### Ne u MVP-u

- svi kolektivni ugovori
- puni payroll compliance
- automatsko pravno tumačenje iznimki
- automatska garancija zakonitosti
- sva sektorska pravila

## 10.6 Conflict object

```text
RuleViolation
- id
- validation_run_id
- rule_key
- severity
- employee_id
- assignment_id nullable
- message
- evidence_json
- suggested_action
- status: OPEN | RESOLVED | OVERRIDDEN
```

## 10.7 Override object

```text
Override
- id
- violation_id
- approved_by_user_id
- reason_code
- reason_text
- created_at
```

---

## 11. UX Strategy

## 11.1 Dva glavna korisnika

### Planner

Želi:

- uvesti zaposlenike
- definirati smjene
- definirati turnus
- automatski generirati raspored
- vidjeti konflikte
- brzo popraviti
- objaviti

Ne želi:

- čitati dokumentaciju
- ručno programirati pravila
- gledati 50 postavki
- izgubiti kontrolu nad rasporedom

### Employee

Želi:

- vidjeti sljedeću smjenu
- vidjeti tjedan/mjesec
- znati što se promijenilo
- dodati u kalendar
- eventualno zatražiti zamjenu/slobodan dan

Ne želi:

- vidjeti engine
- razumjeti pravila
- navigirati kroz kompleksan HR portal

## 11.2 First schedule in 10 minutes

Onboarding cilj:

> Od registracije do prvog draft rasporeda u manje od 10 minuta.

Koraci:

1. Kreiraj organizaciju
2. Dodaj ili uvezi zaposlenike
3. Odaberi predložak smjena
4. Odaberi turnus predložak
5. Dodijeli ljude u grupe
6. Generiraj raspored
7. Popravi konflikte
8. Objavi ili spremi draft

## 11.3 Planner primary screen

Desktop app shell:

```text
Sidebar lijevo:
- Rasporedi
- Zaposlenici
- Odsutnosti
- Turnusi
- Postavke

Top bar:
- Organizacija / lokacija
- Period
- Draft / Published status
- Generate
- Resolve conflicts
- Publish

Main area:
- Calendar grid

Right drawer:
- Detalji smjene
- Konflikti
- Objašnjenje dodjele
- Akcije
```

## 11.4 Employee mobile screen

```text
Sljedeća smjena
- datum
- vrijeme
- lokacija
- tim
- status

Moj tjedan
Moj mjesec
Promjene
Dodaj u kalendar
```

---

## 12. UI Blueprint

## 12.1 App shell

### Desktop planner

- left sidebar 240px
- top bar 64px
- main grid full width
- right drawer 360–480px
- sticky headers
- sticky employee column

### Mobile employee

- bottom navigation
- no complex grid
- cards and list only

## 12.2 Calendar grid

Rows:

- employees

Columns:

- days in selected period

Cell:

- shift code
- time
- location abbreviation
- conflict/warning badge
- locked icon
- changed badge

Compact mode:

- neutral cell background
- colored left border by shift type
- short shift code only

## 12.3 Shift card states

| State | UI |
|---|---|
| generated | subtle auto icon |
| manual | normal card |
| locked | lock icon |
| conflict | red badge |
| warning | amber badge |
| published | stable style |
| changed after publish | changed badge |

## 12.4 Generate flow

Button:

```text
Generiraj raspored
```

Modal / drawer:

1. Period
2. Scope: svi / tim / lokacija
3. Izvor: turnus / coverage / copy previous
4. Poštuj zaključane smjene
5. Pokreni generiranje

After generation:

```text
Raspored generiran
- 312 smjena dodijeljeno
- 4 konflikta
- 11 upozorenja
[Pregledaj konflikte] [Prihvati nacrt]
```

## 12.5 Conflict drawer

Conflict row:

```text
Ivan Horvat · 12.06. · Noćna
Nedovoljan odmor između smjena
Odmor: 9h 30m
Pravilo: minimalno 11h prema konfiguraciji

[Pronađi zamjenu] [Jump to cell] [Override uz razlog]
```

## 12.6 Turnus wizard

Step 1: Predložak

- 12/24
- 12/48
- 24/48
- 2J/2P/2N/2S
- custom

Step 2: Vizualni ciklus

```text
Dan 1: Dnevna
Dan 2: Slobodno
Dan 3: Noćna
Dan 4: Slobodno
```

Step 3: Grupe

```text
Grupa A offset 0
Grupa B offset 1
Grupa C offset 2
```

Step 4: Zaposlenici

- drag employee to group

Step 5: Preview

- 30-day preview
- warning summary

Step 6: Save / Generate

## 12.7 Publish flow

Publish button disabled ako postoje hard errors.

Ako warnings postoje:

```text
Raspored ima 7 upozorenja.
Možete objaviti ako su upozorenja pregledana ili overrideana.
```

Publish confirmation:

```text
Objavit ćete raspored za 1.7.–31.7.
Zaposlenici će dobiti e-mail obavijest.
Objavljena verzija ostat će zapisana.
```

---

## 13. Design System

## 13.1 Navigation

MVP navigacija max 5 stavki:

- Rasporedi
- Zaposlenici
- Odsutnosti
- Turnusi
- Postavke

## 13.2 Colors

| Element | Boja |
|---|---|
| Jutarnja | amber/yellow tint |
| Popodnevna | blue tint |
| Noćna | indigo tint |
| Slobodno | gray |
| Godišnji | green tint |
| Bolovanje | rose tint |
| Dežurstvo | teal tint |
| Pripravnost | purple tint |
| Error | red |
| Warning | amber |
| Published | green |
| Draft | slate |
| Changed | violet/amber |

## 13.3 Components

- AppShell
- Sidebar
- TopBar
- ScheduleGrid
- EmployeeRow
- DayHeader
- ShiftCell
- ShiftCard
- ConflictBadge
- StatusBadge
- GenerateScheduleModal
- ConflictDrawer
- ShiftEditDrawer
- TurnusWizard
- PublishModal
- EmployeeMobileDashboard
- EmployeeShiftCard
- ImportWizard
- EmptyState
- LoadingSkeleton

## 13.4 Accessibility

- keyboard navigation for grid
- visible focus states
- ARIA grid pattern
- no color-only meaning
- badges with labels
- reduced motion support
- large touch targets on mobile

---

## 14. Authentication & Authorization

## 14.1 Roles

| Role | Opis |
|---|---|
| Owner | billing, org settings, sve ovlasti |
| Admin | korisnici, postavke, sve operacije bez billinga |
| Scheduler | kreiranje i objava rasporeda |
| Manager | pregled i uređivanje svog tima/lokacije |
| Employee | osobni raspored, zahtjevi |
| Viewer | read-only |

## 14.2 MVP permissions

| Akcija | Owner | Admin | Scheduler | Manager | Employee | Viewer |
|---|---|---|---|---|---|---|
| Upravljanje organizacijom | da | da | ne | ne | ne | ne |
| Dodavanje zaposlenika | da | da | da | ograničeno | ne | ne |
| Kreiranje smjena | da | da | da | da | ne | ne |
| Kreiranje turnusa | da | da | da | da | ne | ne |
| Generiranje rasporeda | da | da | da | da | ne | ne |
| Override warninga | da | da | da | ograničeno | ne | ne |
| Objavljivanje | da | da | da | da | ne | ne |
| Pregled osobnog rasporeda | da | da | da | da | da | ne |

---

## 15. Integrations

## 15.1 MVP integracije

- CSV import zaposlenika
- CSV export rasporeda
- PDF export rasporeda
- iCal feed po zaposleniku
- e-mail obavijest pri objavi

## 15.2 Phase 2 integracije

- Google Calendar sync
- Outlook Calendar sync
- SMS/push notifikacije
- Slack/Teams
- payroll export
- HRIS import
- API
- Zapier/Make

## 15.3 Calendar integration decision

MVP koristi read-only iCal feed, ne full two-way sync.

Razlog:

- manje kompleksnosti
- manje rizika
- jasniji source of truth
- vanjski kalendari mogu kasniti s osvježavanjem

Za hitne promjene koristiti direktne notifikacije, ne oslanjati se samo na calendar sync.

---

## 16. Security & Privacy

## 16.1 Osnovna pravila

- tenant isolation
- RBAC
- audit log
- invite links with expiration
- scoped exports
- employee vidi samo svoj raspored by default
- manager vidi samo svoj scope
- admin actions logged
- support impersonation disabled in MVP or strongly audited

## 16.2 GDPR posture

Ne pohranjivati medicinske detalje. Bolovanje je samo status odsutnosti.

Ne pohranjivati nepotrebne osobne podatke.

Brisanje zaposlenika:

- osobni podaci anonimizirani
- povijesni rasporedi ostaju zbog poslovne evidencije

## 16.3 Audit log mora pratiti

- kreiranje smjene
- izmjenu smjene
- brisanje smjene
- generiranje rasporeda
- objavu rasporeda
- override konflikta
- promjenu ruleseta
- export rasporeda
- promjenu role/permissiona

---

## 17. Performance & Scalability

## 17.1 Ciljevi za MVP

| Akcija | Cilj |
|---|---|
| Učitavanje planner grida | < 1.5s |
| Drag/drop reakcija | instant / optimistic |
| Validacija jedne izmjene | < 200ms |
| Generiranje rasporeda za 50 zaposlenika / 30 dana | < 10s |
| Export PDF | async, obavijest kad je gotovo |
| Employee dashboard | < 1s |

## 17.2 Skalabilnost

Planirati za:

- 50 zaposlenika u MVP-u
- 100–250 zaposlenika u prvom komercijalnom use caseu
- 500+ kasnije

## 17.3 Tehničke smjernice

- grid virtualization za velike rasporede
- paginacija zaposlenika ili grouping po timovima
- background generation
- async exporti
- cache read-only published schedules
- indexes on employee_id/date/schedule_version_id

---

## 18. Testing & QA

## 18.1 Obavezni testovi

- turnus 12/24
- turnus 12/48
- turnus 24/48
- 2J/2P/2N/2S
- odsutnost unutar turnusa
- povratak u ciklus
- ručni override
- locked assignment
- partial regeneration
- noćna smjena preko ponoći
- DST promjena
- preklapanje smjena
- nedovoljan odmor
- export published version
- employee vidi samo svoj raspored
- tenant A ne vidi tenant B

## 18.2 Golden datasets

Napraviti set testnih organizacija:

1. Zaštitarska firma 24/7
2. Tehnički servis s dežurstvima
3. Ugostiteljski tim s tjednim smjenama

Svaki dataset mora imati očekivani output.

---

## 19. Analytics & Product Metrics

## 19.1 Ključne metrike

- time_to_first_schedule
- first_schedule_generated
- first_schedule_published
- generation_acceptance_rate
- manual_edit_rate
- conflict_resolution_rate
- override_rate
- employee_schedule_view_rate
- export_generated
- return_to_excel_signal

## 19.2 Event plan

```text
org_created
employees_imported
shift_type_created
rotation_template_created
schedule_generated
schedule_generation_failed
conflict_detected
conflict_resolved
override_used
assignment_locked
partial_regeneration_started
schedule_published
employee_schedule_viewed
ical_feed_clicked
pdf_export_generated
csv_export_generated
```

---

## 20. Pricing & Packaging

## 20.1 Free-first model

Cilj: niska barijera za isprobavanje.

Preporuka:

| Paket | Cijena | Limit | Funkcije |
|---|---:|---|---|
| Free | 0 € | do 10–15 zaposlenika | ručni raspored, osnovni turnus, employee view, export |
| Starter | mjesečni flat + mali per employee | male firme | auto-generation, Croatia core ruleset, email |
| Growth | viši flat + per employee | više lokacija | napredna pravila, audit, višestruki timovi |
| Enterprise | custom | veće org | SSO, API, custom rules, SLA |

## 20.2 Ne monetizirati prerano

Ne zaključati odmah osnovnu vrijednost. Ako korisnik ne doživi automatsko generiranje, neće shvatiti proizvod.

Free plan mora pokazati vrijednost, ali plaćeni plan mora otključati ozbiljan operativni use case.

---

## 21. MVP Scope

## 21.1 U MVP-u

- multi-tenant organization
- auth
- role basics
- employees
- CSV import
- teams
- locations
- shift types
- turnus templates
- turnus wizard
- schedule calendar grid
- automatic schedule generation v1
- manual edit
- locked shifts
- partial regeneration
- basic Croatia ruleset
- conflict detection
- absences
- draft/published model
- employee mobile view
- PDF/CSV export
- iCal feed
- email notification
- audit log basic

## 21.2 Nije u MVP-u

- payroll
- full time attendance
- native mobile app
- AI optimizer
- OR-Tools production solver
- multi-country rules
- all collective agreements
- advanced shift swaps
- SMS/push
- Google/Outlook two-way sync
- complex billing portal
- complex HR module

## 21.3 MVP build order

1. Tenant/auth/roles
2. Employees + import
3. Shift types + teams + locations
4. SchedulePeriod + ScheduleVersion
5. Manual grid
6. Absences
7. Rules engine v1
8. Turnus model
9. Turnus wizard
10. Auto-generation v1
11. Conflict drawer
12. Publish flow
13. Employee view
14. Export/iCal/email
15. Audit log
16. QA/golden datasets

---

## 22. Phase 2 Roadmap

## 22.1 3–6 mjeseci

- shift swap requests
- manager approvals
- PWA polish
- advanced exports
- industry templates
- better fairness rules
- advanced notification rules
- calendar sync improvements

## 22.2 6–12 mjeseci

- OR-Tools / Timefold worker
- advanced optimizer
- multi-location templates
- payroll integrations
- API
- billing
- advanced compliance module
- collective agreement overlays
- SMS/push
- SSO for enterprise

---

## 23. Risks & Mitigations

| Rizik | Ublažavanje |
|---|---|
| Preširok scope | MVP vezati uz jedan dominantni workflow |
| Prekompleksan UI | progressive disclosure, 5 navigacijskih stavki max |
| Loš turnus model | first-class rotation entities |
| Black-box generator | assignment decisions + explanation |
| Pravna odgovornost | disclaimer + ruleset versioning + legal review |
| Krivo tumačenje ZOR-a | pravila konfigurabilna, vanjska provjera najosjetljivijih defaulta |
| Loša tenant izolacija | organization_id + RLS + permission tests |
| Spori grid | virtualization + grouping |
| Loše notifikacije | published snapshot + changed status |
| Povratak korisnika u Excel | export je podržan, ali aplikacija mora ostati source of truth |

---

## 24. Developer Handoff Checklist

- [ ] Inicijalizirati Next.js + TypeScript + Tailwind + shadcn/ui
- [ ] Postaviti PostgreSQL/Supabase projekt
- [ ] Definirati multi-tenant schema bazu
- [ ] Implementirati auth i membership model
- [ ] Implementirati employees + CSV import
- [ ] Implementirati shift types, teams, locations
- [ ] Implementirati schedule periods i schedule versions
- [ ] Implementirati manual calendar grid
- [ ] Implementirati absences
- [ ] Implementirati rules engine v1
- [ ] Implementirati Croatia core ruleset seed
- [ ] Implementirati turnus template model
- [ ] Implementirati turnus wizard
- [ ] Implementirati automatic generation v1
- [ ] Implementirati conflict drawer
- [ ] Implementirati locked shifts i partial regeneration
- [ ] Implementirati publish flow
- [ ] Implementirati employee mobile view
- [ ] Implementirati PDF/CSV/iCal export
- [ ] Implementirati email notification
- [ ] Implementirati audit log
- [ ] Implementirati golden test datasets
- [ ] Implementirati tenant isolation tests
- [ ] Dodati legal disclaimer copy

---

## 25. Acceptance Criteria for MVP

MVP je prihvatljiv ako:

1. Planner može uvesti zaposlenike iz CSV-a.
2. Planner može definirati osnovne smjene.
3. Planner može kreirati turnus kroz wizard.
4. Sustav može automatski generirati raspored za 30 dana.
5. Sustav prikazuje konflikte i upozorenja.
6. Planner može ručno izmijeniti i zaključati smjenu.
7. Planner može djelomično regenerirati raspored.
8. Planner može objaviti raspored.
9. Employee može vidjeti svoj raspored na mobitelu.
10. Export PDF/CSV radi za objavljenu verziju.
11. iCal feed radi za zaposlenika.
12. Audit log bilježi ključne promjene.
13. Tenant izolacija je testirana.
14. Aplikacija nigdje ne tvrdi da daje pravni savjet.

---

## 26. Final Recommendation

Da sam principal architect na ovom projektu, gradio bih:

```text
Next.js + TypeScript
PostgreSQL / Supabase
Drizzle ORM
Vercel
Tailwind + shadcn/ui
Trigger.dev ili pg-boss
Deterministički scheduling engine v1
Croatia core ruleset v1
Turnus-first data model
```

Prvi MVP bih fokusirao na:

```text
Privatna zaštita / facility 24/7 operacije
```

Prvi proizvodni workflow:

```text
Uvezi zaposlenike → definiraj smjene → kreiraj turnus → generiraj raspored → riješi konflikte → objavi → zaposlenik vidi raspored
```

Najvažnija arhitektonska odluka:

> Scheduling engine, rules engine i UI moraju biti odvojeni slojevi.

Najvažnija product odluka:

> Automatsko generiranje je core vrijednost, ali planer uvijek ostaje u kontroli.

Najvažnija UX odluka:

> Planer dobiva pametniji Excel. Zaposlenik dobiva samo svoj raspored.

