/** Cloudflare Pages Functions entry points; each app's `functions/` catch-all re-exports one of these. */
import { handle } from 'hono/cloudflare-pages';
import { createAdminApp } from './admin';
import { createPublicApp } from './public';

export const onPublicRequest = handle(createPublicApp());
export const onAdminRequest = handle(createAdminApp());
