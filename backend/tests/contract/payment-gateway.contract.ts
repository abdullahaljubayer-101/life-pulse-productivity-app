import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Order, PaymentGateway } from "../../src/ports/payment-gateway.ts";

interface Opened {
  gateway: PaymentGateway;
  /** What a person does on the page of the gateway. */
  finish: (reference: string, status: "paid" | "failed" | "cancelled") => Promise<void>;
}

export function describePaymentGateway(name: string, open: () => Promise<Opened>) {
  describe(`${name} keeps the payment contract`, () => {
    let service: Opened;
    let order: Order;
    beforeEach(async () => {
      service = await open();
      order = { id: randomUUID(), amount: 19_900, currency: "BDT", returnUrl: "https://example.com/pro" };
    });

    it("starts open, on a page of its own", async () => {
      const { reference, pageUrl } = await service.gateway.start(order);
      expect(pageUrl).toMatch(/^https:\/\//);
      expect(await service.gateway.check(reference)).toEqual({ status: "open", orderId: order.id, amount: 19_900, currency: "BDT" });
    });

    it.each(["paid", "failed", "cancelled"] as const)("says %s with the order and the exact amount", async (status) => {
      const { reference } = await service.gateway.start(order);
      await service.finish(reference, status);
      expect(await service.gateway.check(reference)).toEqual({ status, orderId: order.id, amount: 19_900, currency: "BDT" });
    });

    it("does not know an invented reference", async () => {
      expect(await service.gateway.check(randomUUID())).toBeNull();
    });
  });
}
