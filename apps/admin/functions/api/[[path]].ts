// Admin API (/api/*), same origin as the portal, behind Cloudflare Access. See packages/server.
export { onAdminRequest as onRequest } from '@legalpuente/server/pages';
