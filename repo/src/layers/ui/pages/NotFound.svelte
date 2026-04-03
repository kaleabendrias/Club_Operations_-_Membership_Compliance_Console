<script>
  import { navigate } from '../router.js';
</script>

<div class="not-found">
  <h1>404</h1>
  <p>Page not found.</p>
  <button onclick={() => navigate('/')}>Back to Dashboard</button>
</div>

<style>
  .not-found { text-align: center; padding: 4rem 1rem; }
  h1 { font-size: 4rem; color: #cbd5e1; margin: 0; }
  p { color: #64748b; margin: 0.5rem 0 1.5rem; }
  button {
    padding: 0.5rem 1.25rem; border: none; border-radius: 6px;
    background: #3b82f6; color: #fff; cursor: pointer;
  }
</style>
