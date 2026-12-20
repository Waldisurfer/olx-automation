import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { config } from '../config/AppConfig.js';
import { AllegroTokenRepository } from '../db/repositories/AllegroTokenRepository.js';
import { AllegroAuthService, allegroCredentialsConfigured } from './AllegroAuthService.js';

const FIVE_MINUTES_MS = 5 * 60 * 1000;
const ALLEGRO_ACCEPT = 'application/vnd.allegro.public.v1+json';

function createClient(): AxiosInstance {
  const client = axios.create({
    baseURL: config.allegro.apiUrl,
    headers: {
      Accept: ALLEGRO_ACCEPT,
      'Content-Type': ALLEGRO_ACCEPT,
      'Accept-Language': 'pl-PL',
    },
  });

  client.interceptors.request.use(async (req: InternalAxiosRequestConfig) => {
    if (!allegroCredentialsConfigured()) {
      throw new Error('Allegro nie jest połączone. Brak ALLEGRO_CLIENT_ID albo ALLEGRO_CLIENT_SECRET.');
    }
    let token = await AllegroTokenRepository.get();
    if (!token) throw new Error('Allegro nie jest połączone. Brak tokenu użytkownika.');

    if (token.expiresAt - Date.now() < FIVE_MINUTES_MS) {
      token = await AllegroAuthService.refreshToken(token.refreshToken);
    }

    req.headers.Authorization = `Bearer ${token.accessToken}`;
    return req;
  });

  client.interceptors.response.use(
    (res) => res,
    async (error) => {
      if (error.response?.status === 401 && !error.config._retried) {
        const token = await AllegroTokenRepository.get();
        if (token) {
          error.config._retried = true;
          const fresh = await AllegroAuthService.refreshToken(token.refreshToken);
          error.config.headers.Authorization = `Bearer ${fresh.accessToken}`;
          return client.request(error.config);
        }
      }
      return Promise.reject(error);
    },
  );

  return client;
}

export const allegroApi = createClient();
