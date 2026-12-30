export interface Order {
  id: string;
  /** In the smallest unit, so 199 taka are 19900 poisha. */
  amount: number;
  currency: string;
  /** Where the page of the gateway sends the person afterwards. Coming back proves nothing. */
  returnUrl: string;
}

export interface PaymentCheck {
  status: "paid" | "failed" | "cancelled" | "open";
  orderId: string;
  amount: number;
  currency: string;
}

export interface PaymentGateway {
  /** Starts a payment. The person pays on the page of the gateway, so card data never touches our code. */
  start(order: Order): Promise<{ reference: string; pageUrl: string }>;

  /** Asks the gateway itself. Only this answer counts. `null` when it does not know the reference. */
  check(reference: string): Promise<PaymentCheck | null>;
}
