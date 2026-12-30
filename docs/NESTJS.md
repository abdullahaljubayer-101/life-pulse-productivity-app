# NestJS in this repo

A short explanation of the parts of NestJS, each with a real file. I wrote it to learn them myself.

## What happens to a request

`GET /api/health` goes through these steps, from top to bottom:

| Step | Part of NestJS | File | What it does here |
|---|---|---|---|
| 1 | middleware | [request-id.middleware.ts](../backend/src/common/request/request-id.middleware.ts) | gives the request a number |
| 2 | guards | [app-version.guard.ts](../backend/src/common/guards/app-version.guard.ts), [rate-limit.guard.ts](../backend/src/common/guards/rate-limit.guard.ts) | decide if it may go on |
| 3 | pipe | [validation.pipe.ts](../backend/src/common/validation.pipe.ts) | checks the input, if there is one |
| 4 | controller | [health.controller.ts](../backend/src/health/health.controller.ts) | knows the address, and calls the service |
| 5 | service | [health.service.ts](../backend/src/health/health.service.ts) | does the work |
| if something fails | exception filter | [error.filter.ts](../backend/src/common/errors/error.filter.ts) | makes the answer for the error |

## Modules

A module is a box for one part of the app. It says which controllers and services belong together.

```ts
@Module({ controllers: [HealthController], providers: [HealthService] })
export class HealthModule {}
```

[app.module.ts](../backend/src/app.module.ts) puts all boxes together. A service is private to its module until the module exports it. [InfrastructureModule](../backend/src/infrastructure/infrastructure.module.ts) exports the database and is `@Global()`, so every module can use it.

**Why:** each feature has its own folder, and I can see what depends on what.

## Providers and dependency injection

A provider is something that NestJS makes for me and hands to whoever asks. Most providers are services, with `@Injectable()`. A class never makes its helpers with `new`. It only names them in its constructor:

```ts
constructor(private readonly health: HealthService) {}
```

A class has a name that NestJS can look for. An interface has not, because TypeScript removes it when the code is built. So each interface gets a token in [tokens.ts](../backend/src/ports/tokens.ts), and I ask for the token:

```ts
constructor(@Inject(DATABASE) private readonly database: Database) {}
```

[infrastructure.module.ts](../backend/src/infrastructure/infrastructure.module.ts) decides what stands behind a token. With `DATABASE_URL` it is Postgres, without it a database in memory. `HealthService` does not know which one it got.

**Why:** in a test I hand in something else and change nothing in the service. See [start-app.ts](../backend/tests/helpers/start-app.ts), which uses `overrideProvider(DATABASE)`.

## Guards

A guard answers one question before the controller runs: may this request go on? It returns `true` or throws an error.

[RateLimitGuard](../backend/src/common/guards/rate-limit.guard.ts) counts how often one network asks. How much is allowed stands at the route, as a decorator. The guard reads it with the `Reflector`:

```ts
@Get()
@RateLimit({ name: "health", limit: 60, seconds: 60 })
```

Both guards are registered as `APP_GUARD` in `app.module.ts`, so they run for every route, and nobody can forget them. They run in the order of that list. Sign-in and roles will be guards too.

## Pipes

A pipe gets the input before the controller does. It can check it, change it or refuse it.

[ValidationPipe](../backend/src/common/validation.pipe.ts) takes a Zod schema from the route. The controller then only sees input that is right, without unknown fields:

```ts
create(@Body({ schema: personSchema }) person: Person)
```

NestJS 12 has a pipe for this, and mine only adds my own error format. The example is from a test, [errors.test.ts](../backend/tests/api/errors.test.ts), because no real route takes input yet.

## Exception filters

A filter catches errors that nobody else has caught, and makes the answer. [ErrorFilter](../backend/src/common/errors/error.filter.ts) is the only one. A service throws an `AppError` with a code, and the filter turns it into this:

```json
{ "error": { "code": "not_found", "message": "This address does not exist.", "fields": {}, "requestId": "..." } }
```

Every other error becomes `internal_error` without details. The details go to the log with the same number, but never what a person typed.

**Why:** services do not think about HTTP, both apps read one format, and no stack trace can get out.

## Questions I can answer now

- **Middleware, guard or pipe?** Middleware runs first and does not know which route comes. A guard knows the route and says yes or no. A pipe works on the input.
- **Why not check the rights in the controller?** Somebody would forget it once. A global guard cannot be forgotten.
- **What is a provider with `useFactory`?** NestJS calls my function to make it. I use it to choose an adapter after a look at the settings.
- **How do I test it?** [health.test.ts](../backend/tests/api/health.test.ts) starts the whole app, exchanges the database and sends real requests.
