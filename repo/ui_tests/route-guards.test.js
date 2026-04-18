/**
 * UI integration tests: Route guard enforcement and nav visibility.
 * Tests the permission-based routing logic that App.svelte and NavRail use.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { signIn, signOut, checkPermission } from '../src/layers/application-services/auth-service.js';

// Route config mirrors App.svelte
const routeConfig = {
  '/':                 { permission: null },
  '/members':          { permission: 'member:read' },
  '/documents':        { permission: 'document:read' },
  '/operations':       { permission: 'ops:read' },
  '/analytics':        { permission: 'analytics:read' },
  '/compliance':       { permission: 'audit:view' },
  '/tenants':          { permission: 'settings:manage' },
  '/keys':             { permission: 'compliance:manage' },
  '/settings':         { permission: 'settings:manage' },
  '/business-config':  { permission: 'compliance:manage' },
};

// NavRail link config (mirrors NavRail.svelte allLinks)
const navLinks = [
  { path: '/',                 permission: null },
  { path: '/members',          permission: 'member:read' },
  { path: '/documents',        permission: 'document:read' },
  { path: '/operations',       permission: 'ops:read' },
  { path: '/analytics',        permission: 'analytics:read' },
  { path: '/compliance',       permission: 'audit:view' },
  { path: '/tenants',          permission: 'settings:manage' },
  { path: '/keys',             permission: 'compliance:manage' },
  { path: '/settings',         permission: 'settings:manage' },
  { path: '/business-config',  permission: 'compliance:manage' },
];

function canAccessRoute(path) {
  const entry = routeConfig[path];
  if (!entry) return false;
  if (!entry.permission) return true;
  return checkPermission(entry.permission);
}

function visibleNavLinks() {
  return navLinks.filter((l) => !l.permission || checkPermission(l.permission));
}

describe('Route guard enforcement', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  describe('Administrator', () => {
    beforeEach(async () => { await signIn('admin', 'admin123'); });

    it('can access all routes', () => {
      for (const path of Object.keys(routeConfig)) {
        expect(canAccessRoute(path)).toBe(true);
      }
    });

    it('sees all nav links', () => {
      expect(visibleNavLinks().length).toBe(navLinks.length);
    });
  });

  describe('Coach', () => {
    beforeEach(async () => { await signIn('coach', 'coach123'); });

    it('can access dashboard, members, documents, operations', () => {
      expect(canAccessRoute('/')).toBe(true);
      expect(canAccessRoute('/members')).toBe(true);
      expect(canAccessRoute('/documents')).toBe(true);
      expect(canAccessRoute('/operations')).toBe(true);
    });

    it('cannot access analytics, tenants, keys, settings', () => {
      expect(canAccessRoute('/analytics')).toBe(false);
      expect(canAccessRoute('/tenants')).toBe(false);
      expect(canAccessRoute('/keys')).toBe(false);
      expect(canAccessRoute('/settings')).toBe(false);
    });

    it('cannot access compliance (no audit:view)', () => {
      expect(canAccessRoute('/compliance')).toBe(false);
    });

    it('sees only permitted nav links', () => {
      const visible = visibleNavLinks();
      const visiblePaths = visible.map((l) => l.path);
      expect(visiblePaths).toContain('/');
      expect(visiblePaths).toContain('/members');
      expect(visiblePaths).toContain('/operations');
      expect(visiblePaths).not.toContain('/analytics');
      expect(visiblePaths).not.toContain('/settings');
      expect(visiblePaths).not.toContain('/keys');
    });
  });

  describe('Auditor', () => {
    beforeEach(async () => { await signIn('auditor', 'audit123'); });

    it('can access dashboard, members, documents, operations, analytics, compliance', () => {
      expect(canAccessRoute('/')).toBe(true);
      expect(canAccessRoute('/members')).toBe(true);
      expect(canAccessRoute('/analytics')).toBe(true);
      expect(canAccessRoute('/compliance')).toBe(true);
    });

    it('cannot access tenants, keys, settings', () => {
      expect(canAccessRoute('/tenants')).toBe(false);
      expect(canAccessRoute('/keys')).toBe(false);
      expect(canAccessRoute('/settings')).toBe(false);
    });
  });

  describe('Front Desk', () => {
    beforeEach(async () => { await signIn('frontdesk', 'desk123'); });

    it('can access member/document/operations pages', () => {
      expect(canAccessRoute('/members')).toBe(true);
      expect(canAccessRoute('/documents')).toBe(true);
      expect(canAccessRoute('/operations')).toBe(true);
    });

    it('cannot access admin pages', () => {
      expect(canAccessRoute('/tenants')).toBe(false);
      expect(canAccessRoute('/keys')).toBe(false);
      expect(canAccessRoute('/settings')).toBe(false);
    });
  });

  describe('Unauthorized direct route access', () => {
    it('no session means no route access except dashboard guard fallback', () => {
      // Without sign-in, checkPermission returns false for everything
      expect(checkPermission('member:read')).toBe(false);
      expect(checkPermission('settings:manage')).toBe(false);
    });

    it('Coach accessing /settings route guard returns false', async () => {
      await signIn('coach', 'coach123');
      expect(canAccessRoute('/settings')).toBe(false);
    });

    it('Coach accessing /keys route guard returns false', async () => {
      await signIn('coach', 'coach123');
      expect(canAccessRoute('/keys')).toBe(false);
    });

    it('Auditor accessing /tenants route guard returns false', async () => {
      await signIn('auditor', 'audit123');
      expect(canAccessRoute('/tenants')).toBe(false);
    });
  });

  describe('Sign-out clears all route access', () => {
    it('signing out removes all route permissions', async () => {
      await signIn('admin', 'admin123');
      expect(canAccessRoute('/settings')).toBe(true);
      signOut();
      expect(canAccessRoute('/settings')).toBe(false);
      expect(canAccessRoute('/members')).toBe(false);
    });
  });

  describe('Business Config route', () => {
    it('Administrator can access /business-config', async () => {
      await signIn('admin', 'admin123');
      expect(canAccessRoute('/business-config')).toBe(true);
    });

    it('/business-config appears in nav for Administrator', async () => {
      await signIn('admin', 'admin123');
      const paths = visibleNavLinks().map((l) => l.path);
      expect(paths).toContain('/business-config');
    });

    it('Coach cannot access /business-config', async () => {
      await signIn('coach', 'coach123');
      expect(canAccessRoute('/business-config')).toBe(false);
    });

    it('/business-config is hidden from Coach in nav', async () => {
      await signIn('coach', 'coach123');
      const paths = visibleNavLinks().map((l) => l.path);
      expect(paths).not.toContain('/business-config');
    });

    it('Auditor cannot access /business-config', async () => {
      await signIn('auditor', 'audit123');
      expect(canAccessRoute('/business-config')).toBe(false);
    });
  });

  describe('Public share-link route bypass', () => {
    it('share-link paths are not in the authenticated routeConfig', () => {
      // /share/:token is handled outside routeConfig as a public exception
      expect(routeConfig['/share/tok-abc']).toBeUndefined();
      expect(routeConfig['/share/']).toBeUndefined();
    });

    it('authenticated admin still reaches business-config but not share route via routeConfig', async () => {
      await signIn('admin', 'admin123');
      expect(canAccessRoute('/business-config')).toBe(true);
      // Share link has no routeConfig entry — App.svelte handles it before the gate
      expect(canAccessRoute('/share/any-token')).toBe(false);
    });
  });
});
