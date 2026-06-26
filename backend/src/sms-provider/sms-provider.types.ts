export interface GetPhoneNumberParams {
  serviceName: string;
  activationCodeId: string;
  country?: number;
  operator?: string;
  maxPrice?: number;
}

export interface GetPhoneNumberResult {
  providerOrderId: string;
  phoneNumber: string;
  expiresInSeconds: number;
}

export interface GetSmsResult {
  received: boolean;
  content?: string;
  providerMessageId?: string;
}

export interface ProviderPriceInfo {
  cost: number;
  count: number;
  physicalCount: number;
}

export type ProviderPrices = Record<string, Record<string, ProviderPriceInfo>>;

export interface SmsProviderAdapter {
  getPhoneNumber(params: GetPhoneNumberParams): Promise<GetPhoneNumberResult>;
  getSms(orderId: string): Promise<GetSmsResult>;
  releaseNumber(orderId: string): Promise<void>;
  getPrices(params: { serviceName?: string; country?: number }): Promise<ProviderPrices>;
  verifyWebhookSignature(payload: unknown, signature?: string): boolean;
}
