# Event Ticket Booking System — CLAUDE.md

## Stack
- backend/: NestJS, TypeScript, Prisma, PostgreSQL (docker compose), Jest, Supertest
- frontend/: React, TypeScript, Vite, Tailwind, Vitest, React Testing Library

## Rules (source of truth: assessment.pdf)
1. The PDF is the source of truth. Use its exact endpoint paths, field names and rules. Do not invent endpoints or fields.
2. Where the PDF is silent, list the gap and ask.
3. User answers (source of truth):
   - Admin is created by a seed script; `register` never accepts a role.
   - Money is stored as integer **paise** internally; the API accepts/returns `price` in **rupees** (number, max 2 decimals). Document this in the README.
   - The user id always comes from the JWT (never from the request body).
   - Deleting an event that has bookings returns `409`.
4. Seat changes (booking, cancelling, adding seats) must be **atomic** so seats can never go negative under concurrent requests. Never read-then-write.
5. Strict TDD: failing test committed as `test:`, then minimal code as `feat:`, then `refactor:` if useful. Every AI-assisted commit ends with a `Co-authored-by` trailer.
6. Never commit secrets; keep `.env.example`.
7. Never edit or summarise chat history; the user copies raw session files into `prompts/` themselves. Do not write the "My AI Usage" reflection.

## Consistent JSON error format
`{ "statusCode": <int>, "message": "<clear message>", "error": "<short code>" }`
- Unknown event -> `404`
- Cancelling someone else's booking -> `403`
- Duplicate event code -> `409`

## API endpoints (exact, from PDF)
| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | /api/auth/register | public | role never accepted |
| POST | /api/auth/login | public | |
| POST | /api/events | protected, admin | add event |
| GET | /api/events | protected | upcoming only |
| GET | /api/events/search | protected | upcoming only; search by name/venue/category/date range/price range |
| PUT | /api/events/:id | protected, admin | update event; duplicate code -> 409 |
| DELETE | /api/events/:id | protected, admin | 409 if bookings exist |
| POST | /api/events/:id/book | protected | body `{ tickets }`; atomic |
| POST | /api/events/:id/add-seats | protected, admin | body `{ seats }`; atomic increment |
| GET | /api/bookings/me | protected | logged-in user's bookings |
| POST | /api/bookings/:id/cancel | protected | owner only; before event starts; cannot cancel twice; atomic |

## NestJS <-> Spring Boot mapping (Java background)
| NestJS | Spring Boot |
|--------|-------------|
| `@Module()` | `@Configuration` / component-scan package |
| `@Controller()` + `@Get/@Post/@Put/@Delete` | `@RestController` + `@RequestMapping` |
| `@Injectable() Service` | `@Service` bean |
| Constructor injection (`private readonly svc`) | `@Autowired` constructor injection |
| DTO + `class-validator` | `@Validated` DTO + Bean Validation (`@NotNull`, etc.) |
| `ExceptionFilter` | `@ControllerAdvice` + `@ExceptionHandler` |
| `AuthGuard` (JWT, Roles) | Security filter chain / `Filter` / `HandlerInterceptor` |
| Prisma Client | Spring Data JPA / `JpaRepository` |