<script>
  import Layout from './layers/ui/components/Layout.svelte';
  import Login from './layers/ui/pages/Login.svelte';
  import Dashboard from './layers/ui/pages/Dashboard.svelte';
  import Members from './layers/ui/pages/Members.svelte';
  import Documents from './layers/ui/pages/Documents.svelte';
  import Operations from './layers/ui/pages/Operations.svelte';
  import Analytics from './layers/ui/pages/Analytics.svelte';
  import Compliance from './layers/ui/pages/Compliance.svelte';
  import Tenants from './layers/ui/pages/Tenants.svelte';
  import Keys from './layers/ui/pages/Keys.svelte';
  import Settings from './layers/ui/pages/Settings.svelte';
  import NotFound from './layers/ui/pages/NotFound.svelte';
  import { route, navigate } from './layers/ui/router.js';
  import { getSession, checkPermission } from './layers/application-services/auth-service.js';

  /** Route config: path -> { component, permission (null = any authenticated user) } */
  const routeConfig = {
    '/':           { component: Dashboard,  permission: null },
    '/members':    { component: Members,    permission: 'member:read' },
    '/documents':  { component: Documents,  permission: 'document:read' },
    '/operations': { component: Operations, permission: 'ops:read' },
    '/analytics':  { component: Analytics,  permission: 'analytics:read' },
    '/compliance': { component: Compliance, permission: 'audit:view' },
    '/tenants':    { component: Tenants,    permission: 'settings:manage' },
    '/keys':       { component: Keys,       permission: 'compliance:manage' },
    '/settings':   { component: Settings,   permission: 'settings:manage' },
  };

  let currentPath = $state('/');
  let session = $state(getSession());

  $effect(() => {
    return route.subscribe((r) => { currentPath = r.path; });
  });

  let Page = $derived.by(() => {
    const entry = routeConfig[currentPath];
    if (!entry) return NotFound;
    // Route guard: if a permission is required and the user lacks it, show Dashboard instead
    if (entry.permission && !checkPermission(entry.permission)) return Dashboard;
    return entry.component;
  });

  function handleLogin(s) {
    session = s;
    navigate('/');
  }

  function handleSignOut() {
    session = null;
    navigate('/');
  }
</script>

{#if !session}
  <Login onLogin={handleLogin} />
{:else}
  <Layout onSignOut={handleSignOut}>
    {#key currentPath}
      <Page />
    {/key}
  </Layout>
{/if}
