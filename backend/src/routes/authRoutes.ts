import { Router } from 'express';
import { config } from '../config/AppConfig.js';
import { OlxAuthService } from '../services/OlxAuthService.js';
import { AllegroAuthService, allegroCredentialsConfigured } from '../services/AllegroAuthService.js';
import { VintedSessionService } from '../services/VintedSessionService.js';
import { getMarketplaceConnections } from '../services/marketplacePublish.js';

export const authRouter = Router();

authRouter.get('/marketplaces/status', async (_req, res, next) => {
  try {
    res.json(await getMarketplaceConnections());
  } catch (err) {
    next(err);
  }
});

authRouter.get('/olx/url', (_req, res) => {
  if (!config.olx.clientId || !config.olx.clientSecret) {
    res.status(400).json({ error: 'Najpierw zapisz OLX_CLIENT_ID i OLX_CLIENT_SECRET. Samo konto OLX nie wystarczy.' });
    return;
  }
  res.json({ url: OlxAuthService.getAuthorizationUrl() });
});

authRouter.get('/olx/callback', async (req, res, next) => {
  try {
    const { code } = req.query;
    if (!code || typeof code !== 'string') {
      res.status(400).json({ error: 'Missing code parameter' });
      return;
    }
    await OlxAuthService.exchangeCode(code);
    res.send('<script>window.close()</script><p>Połączono z OLX! Możesz zamknąć tę kartę.</p>');
  } catch (err) {
    next(err);
  }
});

authRouter.get('/olx/status', async (_req, res, next) => {
  try {
    res.json(await OlxAuthService.getStatus());
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/olx/disconnect', async (_req, res, next) => {
  try {
    await OlxAuthService.disconnect();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/allegro/url', (_req, res) => {
  if (!allegroCredentialsConfigured()) {
    res.status(400).json({ error: 'Allegro nie jest połączone. Brak ALLEGRO_CLIENT_ID albo ALLEGRO_CLIENT_SECRET.' });
    return;
  }
  res.json({ url: AllegroAuthService.getAuthorizationUrl() });
});

authRouter.get('/allegro/callback', async (req, res, next) => {
  try {
    const { code } = req.query;
    if (!code || typeof code !== 'string') {
      res.status(400).json({ error: 'Missing code parameter' });
      return;
    }
    await AllegroAuthService.exchangeCode(code);
    res.send('<script>window.close()</script><p>Połączono z Allegro! Możesz zamknąć tę kartę.</p>');
  } catch (err) {
    next(err);
  }
});

authRouter.get('/allegro/status', async (_req, res, next) => {
  try {
    res.json(await AllegroAuthService.getStatus());
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/allegro/disconnect', async (_req, res, next) => {
  try {
    await AllegroAuthService.disconnect();
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/vinted/status', (_req, res) => {
  res.json(VintedSessionService.getStatus());
});

authRouter.post('/vinted/login', async (_req, res, next) => {
  try {
    res.json(await VintedSessionService.completeSellerLogin());
  } catch (err) {
    next(err);
  }
});

authRouter.delete('/vinted/disconnect', (_req, res) => {
  VintedSessionService.disconnect();
  res.json({ ok: true });
});
