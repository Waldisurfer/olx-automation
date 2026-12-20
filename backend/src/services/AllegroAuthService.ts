import axios from 'axios';
import { config } from '../config/AppConfig.js';
import { AllegroTokenRepository } from '../db/repositories/AllegroTokenRepository.js';
import type { AllegroStoredToken, AllegroTokenResponse } from '../types/AllegroApi.types.js';

function basicAuthHeader(): string {
  return `Basic ${Buffer.from(`${config.allegro.clientId}:${config.allegro.clientSecret}`).toString('base64')}`;
}

export function allegroCredentialsConfigured(): boolean {
  return Boolean(config.allegro.clientId && config.allegro.clientSecret);
}

export const AllegroAuthService = {
  getAuthorizationUrl(): string {
    const params = new URLSearchParams({
      client_id: config.allegro.clientId,
      response_type: 'code',
      redirect_uri: config.allegro.redirectUri,
    });
    return `${config.allegro.authUrl}/authorize?${params.toString()}`;
  },

  async exchangeCode(code: string): Promise<AllegroStoredToken> {
    const response = await axios.post<AllegroTokenResponse>(
      `${config.allegro.authUrl}/token`,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.allegro.redirectUri,
      }),
      {
        headers: {
          Authorization: basicAuthHeader(),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    );
    const token = responseToStored(response.data);
    await AllegroTokenRepository.save(token);
    return token;
  },

  async refreshToken(refreshToken: string): Promise<AllegroStoredToken> {
    const response = await axios.post<AllegroTokenResponse>(
      `${config.allegro.authUrl}/token`,
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
      {
        headers: {
          Authorization: basicAuthHeader(),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    );
    const token = responseToStored(response.data);
    await AllegroTokenRepository.save(token);
    return token;
  },

  async getStatus(): Promise<{ connected: boolean; credentialsConfigured: boolean; expiresAt?: string; reason?: string }> {
    const credentialsConfigured = allegroCredentialsConfigured();
    if (!credentialsConfigured) {
      return {
        connected: false,
        credentialsConfigured: false,
        reason: 'Allegro nie jest połączone. Brak ALLEGRO_CLIENT_ID albo ALLEGRO_CLIENT_SECRET.',
      };
    }
    const token = await AllegroTokenRepository.get();
    if (!token) {
      return {
        connected: false,
        credentialsConfigured: true,
        reason: 'Allegro nie jest połączone. Brak tokenu użytkownika.',
      };
    }
    return {
      connected: true,
      credentialsConfigured: true,
      expiresAt: new Date(token.expiresAt).toISOString(),
    };
  },

  async disconnect(): Promise<void> {
    await AllegroTokenRepository.delete();
  },
};

function responseToStored(data: AllegroTokenResponse): AllegroStoredToken {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}
