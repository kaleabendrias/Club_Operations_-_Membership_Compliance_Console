<script>
  import { route, navigate } from '../router.js';
  import { getSession, signOut, checkPermission } from '../../application-services/auth-service.js';

  let { onSignOut } = $props();

  const allLinks = [
    { path: '/',           label: 'Dashboard',  icon: '⊞', permission: null },
    { path: '/members',    label: 'Members',    icon: '⊟', permission: 'member:read' },
    { path: '/documents',  label: 'Documents',  icon: '⊠', permission: 'document:read' },
    { path: '/operations', label: 'Operations', icon: '⊡', permission: 'ops:read' },
    { path: '/analytics',  label: 'Analytics',  icon: '⊙', permission: 'analytics:read' },
    { path: '/compliance', label: 'Compliance', icon: '⊛', permission: 'audit:view' },
    { path: '/tenants',    label: 'Tenants',    icon: '⊜', permission: 'settings:manage' },
    { path: '/keys',            label: 'Keys',       icon: '⊝', permission: 'compliance:manage' },
    { path: '/settings',        label: 'Settings',   icon: '⊚', permission: 'settings:manage' },
    { path: '/business-config', label: 'Biz Config', icon: '⊕', permission: 'compliance:manage' },
  ];

  let links = $derived(allLinks.filter((l) => !l.permission || checkPermission(l.permission)));

  let current = $state('/');
  let session = $state(getSession());

  $effect(() => {
    return route.subscribe((r) => { current = r.path; });
  });

  function go(path) {
    navigate(path);
  }

  function handleSignOut() {
    signOut();
    if (onSignOut) onSignOut();
  }
</script>

<nav class="rail">
  <div class="brand">LSpa</div>

  {#each links as link}
    <button
      class="rail-btn"
      class:active={current === link.path}
      onclick={() => go(link.path)}
      title={link.label}
    >
      <span class="icon">{link.icon}</span>
      <span class="label">{link.label}</span>
    </button>
  {/each}

  <div class="spacer"></div>

  {#if session}
    <div class="user-info">
      <div class="user-name">{session.name}</div>
      <div class="user-role">{session.role}</div>
    </div>
    <button class="rail-btn sign-out-btn" onclick={handleSignOut} title="Sign Out">
      <span class="icon">⊘</span>
      <span class="label">Sign Out</span>
    </button>
  {/if}
</nav>

<style>
  .rail { display: flex; flex-direction: column; width: 220px; min-height: 100vh; background: #1e293b; color: #e2e8f0; padding: 0; flex-shrink: 0; transition: width 0.2s; }
  .brand { padding: 1.25rem 1rem; font-size: 1.25rem; font-weight: 700; letter-spacing: 0.05em; border-bottom: 1px solid #334155; }
  .rail-btn { display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.75rem 1rem; border: none; background: transparent; color: #94a3b8; font-size: 0.925rem; cursor: pointer; text-align: left; transition: background 0.15s, color 0.15s; }
  .rail-btn:hover { background: #334155; color: #f1f5f9; }
  .rail-btn.active { background: #3b82f6; color: #fff; }
  .icon { font-size: 1.15rem; width: 1.5rem; text-align: center; }
  .spacer { flex: 1; }
  .user-info { padding: 0.6rem 1rem; border-top: 1px solid #334155; }
  .user-name { font-size: 0.85rem; font-weight: 600; color: #e2e8f0; }
  .user-role { font-size: 0.75rem; color: #64748b; }
  .sign-out-btn { border-top: 1px solid #334155; color: #f87171; }
  .sign-out-btn:hover { background: #450a0a; color: #fca5a5; }
  @media (max-width: 768px) {
    .rail { width: 56px; }
    .label, .brand, .user-info { display: none; }
    .rail-btn { justify-content: center; padding: 0.75rem 0; }
  }
</style>
