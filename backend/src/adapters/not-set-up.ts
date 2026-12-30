import { AppError } from "../common/errors/app-error.ts";

/**
 * Stands in for a company whose settings are missing on the live site. Each call answers that this part is not ready,
 * so nobody signs up at a login service that forgets everything, or pays at a gateway that only pretends.
 */
export function notSetUp<Port extends object>(name: string, methods: Record<keyof Port, true>): Port {
  const refuse = () => Promise.reject(new AppError("unavailable", `This part of Life Pulse is not set up yet: ${name}.`));
  return Object.fromEntries(Object.keys(methods).map((method) => [method, refuse])) as Port;
}
