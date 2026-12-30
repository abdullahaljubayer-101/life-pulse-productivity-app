// NestJS finds a class by its name, but an interface is gone when the code runs. So each interface has a token here:
// `constructor(@Inject(DATABASE) private readonly database: Database) {}`

export const DATABASE = Symbol("Database");
