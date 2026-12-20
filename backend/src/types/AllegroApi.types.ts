export interface AllegroTokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

export interface AllegroStoredToken {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface AllegroPrice {
  amount: string;
  currency: 'PLN';
}

export interface AllegroProductOfferPayload {
  name: string;
  productSet: Array<{
    product: {
      name: string;
      category: { id: string };
      images: string[];
    };
    quantity: { value: number };
  }>;
  sellingMode: {
    format: 'BUY_NOW';
    price: AllegroPrice;
  };
  stock: { available: number; unit: 'UNIT' };
  publication: { status: 'ACTIVE' };
  description: {
    sections: Array<{
      items: Array<{ type: 'TEXT'; content: string }>;
    }>;
  };
  images: string[];
  location: {
    city: string;
    countryCode: 'PL';
    postCode: string;
    province: string;
  };
  delivery: {
    handlingTime: string;
    additionalInfo: string;
  };
  external: { id: string };
  language: 'pl-PL';
}

export interface AllegroProductOfferResponse {
  id: string;
  name?: string;
  publication?: { status?: string };
}
