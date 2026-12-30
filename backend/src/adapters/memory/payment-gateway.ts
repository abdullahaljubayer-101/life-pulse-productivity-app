import { randomUUID } from "node:crypto";
import type { Order, PaymentCheck, PaymentGateway } from "../../ports/payment-gateway.ts";

/** A gateway without money. `finish` plays the part of the person on the payment page. */
export class MemoryPaymentGateway implements PaymentGateway {
  private readonly payments = new Map<string, PaymentCheck>();

  start({ id, amount, currency }: Order): Promise<{ reference: string; pageUrl: string }> {
    const reference = randomUUID();
    this.payments.set(reference, { status: "open", orderId: id, amount, currency });
    return Promise.resolve({ reference, pageUrl: `https://payments.example.com/${reference}` });
  }

  check(reference: string): Promise<PaymentCheck | null> {
    const payment = this.payments.get(reference);
    return Promise.resolve(payment ? { ...payment } : null);
  }

  /** `change` is for payments that do not fit the order, for example with a smaller amount. */
  finish(reference: string, status: "paid" | "failed" | "cancelled", change: Partial<PaymentCheck> = {}): void {
    const payment = this.payments.get(reference);
    if (!payment) throw new Error("There is no payment with this reference");
    Object.assign(payment, { status }, change);
  }
}
