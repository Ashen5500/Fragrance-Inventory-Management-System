export type PaymentGatewayId = "payhere" | "webxpay" | "stripe";

export interface GatewayStatus {
  provider: PaymentGatewayId;
  displayName: string;
  configured: boolean;
  mode: "sandbox" | "live" | "unconfigured";
  requiredEnvVars: string[];
  notes: string;
}

export interface GatewayCheckoutRequest {
  provider: PaymentGatewayId;
  invoiceNumber: string;
  amountLkr: number;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
}

export interface GatewayCheckoutResponse {
  supported: boolean;
  configured: boolean;
  status: "ready" | "requires_configuration";
  message: string;
  providerReference?: string;
}

export interface PaymentGatewayAdapter {
  readonly id: PaymentGatewayId;
  getStatus(): GatewayStatus;
  createCheckoutIntent(req: GatewayCheckoutRequest): Promise<GatewayCheckoutResponse>;
}

class PayHereAdapter implements PaymentGatewayAdapter {
  readonly id: PaymentGatewayId = "payhere";

  getStatus(): GatewayStatus {
    const merchantId = process.env.PAYHERE_MERCHANT_ID;
    const secret = process.env.PAYHERE_MERCHANT_SECRET;
    const configured = Boolean(merchantId && secret);
    const sandbox = process.env.PAYHERE_SANDBOX !== "false";
    return {
      provider: "payhere",
      displayName: "PayHere Sri Lanka",
      configured,
      mode: configured ? (sandbox ? "sandbox" : "live") : "unconfigured",
      requiredEnvVars: ["PAYHERE_MERCHANT_ID", "PAYHERE_MERCHANT_SECRET", "PAYHERE_SANDBOX"],
      notes: configured
        ? "PayHere merchant credentials detected."
        : "Not connected. Set PAYHERE_MERCHANT_ID and PAYHERE_MERCHANT_SECRET to enable live PayHere checkout, or record PayHere payments manually.",
    };
  }

  async createCheckoutIntent(req: GatewayCheckoutRequest): Promise<GatewayCheckoutResponse> {
    const status = this.getStatus();
    if (!status.configured) {
      return {
        supported: true,
        configured: false,
        status: "requires_configuration",
        message: status.notes,
      };
    }
    return {
      supported: true,
      configured: true,
      status: "ready",
      providerReference: `PH-${req.invoiceNumber}`,
      message: "PayHere checkout intent prepared.",
    };
  }
}

class WebxPayAdapter implements PaymentGatewayAdapter {
  readonly id: PaymentGatewayId = "webxpay";

  getStatus(): GatewayStatus {
    const configured = Boolean(process.env.WEBXPAY_SECRET_KEY && process.env.WEBXPAY_PUBLIC_KEY);
    return {
      provider: "webxpay",
      displayName: "WebxPay Sri Lanka",
      configured,
      mode: configured ? "live" : "unconfigured",
      requiredEnvVars: ["WEBXPAY_SECRET_KEY", "WEBXPAY_PUBLIC_KEY"],
      notes: configured
        ? "WebxPay keys detected."
        : "Not connected. Configure WEBXPAY_SECRET_KEY and WEBXPAY_PUBLIC_KEY, or record WebxPay transactions manually.",
    };
  }

  async createCheckoutIntent(req: GatewayCheckoutRequest): Promise<GatewayCheckoutResponse> {
    const status = this.getStatus();
    if (!status.configured) {
      return {
        supported: true,
        configured: false,
        status: "requires_configuration",
        message: status.notes,
      };
    }
    return {
      supported: true,
      configured: true,
      status: "ready",
      providerReference: `WXP-${req.invoiceNumber}`,
      message: "WebxPay checkout intent prepared.",
    };
  }
}

class StripeAdapter implements PaymentGatewayAdapter {
  readonly id: PaymentGatewayId = "stripe";

  getStatus(): GatewayStatus {
    const configured = Boolean(process.env.STRIPE_SECRET_KEY);
    return {
      provider: "stripe",
      displayName: "Stripe",
      configured,
      mode: configured ? "live" : "unconfigured",
      requiredEnvVars: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
      notes: configured
        ? "Stripe secret key detected."
        : "Not connected. Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to enable Stripe card links.",
    };
  }

  async createCheckoutIntent(req: GatewayCheckoutRequest): Promise<GatewayCheckoutResponse> {
    const status = this.getStatus();
    if (!status.configured) {
      return {
        supported: true,
        configured: false,
        status: "requires_configuration",
        message: status.notes,
      };
    }
    return {
      supported: true,
      configured: true,
      status: "ready",
      providerReference: `STR-${req.invoiceNumber}`,
      message: "Stripe checkout session ready.",
    };
  }
}

const ADAPTERS: Record<PaymentGatewayId, PaymentGatewayAdapter> = {
  payhere: new PayHereAdapter(),
  webxpay: new WebxPayAdapter(),
  stripe: new StripeAdapter(),
};

export function getAllGatewayStatuses(): GatewayStatus[] {
  return Object.values(ADAPTERS).map((adapter) => adapter.getStatus());
}

export function getPaymentGatewayAdapter(provider: PaymentGatewayId): PaymentGatewayAdapter {
  return ADAPTERS[provider];
}
