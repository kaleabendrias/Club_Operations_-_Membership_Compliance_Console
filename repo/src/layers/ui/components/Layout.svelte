<script>
  import NavRail from './NavRail.svelte';
  let { children, onSignOut } = $props();
</script>

<div class="shell">
  <NavRail onSignOut={onSignOut} />
  <main class="content">
    {@render children()}
  </main>
</div>

<style>
  .shell {
    display: flex;
    min-height: 100vh;
    background: #f8fafc;
  }
  .content {
    flex: 1;
    padding: 2rem;
    overflow-y: auto;
  }
  @media (max-width: 768px) {
    .content { padding: 1rem; }
  }
</style>
