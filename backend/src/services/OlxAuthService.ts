import axios from 'axios';
import { config } from '../config/AppConfig.js';
import { OlxTokenRepository } from '../db/repositories/OlxTokenRepository.js';
import type { OlxTokenResponse, OlxStoredToken } from '../types/OlxApi.types.js';

export const OlxAuthService = {
  getAuthorizationUrl(): string {
    const params = new URLSearchParams({
      client_id: config.olx.clientId,
      response_type: 'code',
      redirect_uri: config.olx.redirectUri,
      scope: 'read write v2',
    });
    return `${config.olx.baseUrl}/oauth/authorize/?${params.toString()}`;
  },

  async exchangeCode(code: string): Promise<OlxStoredToken> {
    const response = await axios.post<OlxTokenResponse>(
      `${config.olx.apiUrl}/open/oauth/token`,
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: config.olx.redirectUri,
        client_id: config.olx.clientId,
        client_secret: config.olx.clientSecret,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const token = responseToStored(response.data);
    await OlxTokenRepository.save(token);
    return token;
  },

  async refreshToken(refreshToken: string): Promise<OlxStoredToken> {
    const response = await axios.post<OlxTokenResponse>(
      `${config.olx.apiUrl}/open/oauth/token`,
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: config.olx.clientId,
        client_secret: config.olx.clientSecret,
      }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const token = responseToStored(response.data);
    await OlxTokenRepository.save(token);
    return token;
  },

  async getStatus(): Promise<{ connected: boolean; credentialsConfigured: boolean; expiresAt?: string; reason?: string }> {
    const credentialsConfigured = Boolean(config.olx.clientId && config.olx.clientSecret);
    if (!credentialsConfigured) {
      return {
        connected: false,
        credentialsConfigured: false,
        reason: 'OLX nie jest połączone. Brak OLX_CLIENT_ID albo OLX_CLIENT_SECRET.',
      };
    }
    const token = await OlxTokenRepository.get();
    if (!token) {
      return {
        connected: false,
        credentialsConfigured: true,
        reason: 'OLX nie jest połączone. Brak tokenu użytkownika.',
      };
    }
    return {
      connected: true,
      credentialsConfigured: true,
      expiresAt: new Date(token.expiresAt).toISOString(),
    };
  },

  async disconnect(): Promise<void> {
    await OlxTokenRepository.delete();
  },
};

function responseToStored(data: OlxTokenResponse): OlxStoredToken {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}
