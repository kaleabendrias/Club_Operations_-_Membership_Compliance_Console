import { describe, it, expect, beforeEach } from 'vitest';
import { render } from '@testing-library/svelte';
import { signIn, signOut } from '../src/layers/application-services/auth-service.js';
import MemberDrawer from '../src/layers/ui/components/MemberDrawer.svelte';

const baseMember = {
  id: 'mbr-001',
  firstName: 'John',
  lastName: 'Smith',
  idNumber: '****4829',
  idType: 'Driver License',
  dob: '**/**/1985',
  status: 'Active',
  tier: 'Premium',
  points: 500,
  storedValue: 0,
  blacklisted: false,
  riskFlags: [],
  tenantId: 'tenant-a',
};

describe('MemberDrawer', () => {
  beforeEach(async () => {
    signOut();
    await signIn('admin', 'admin123');
  });

  it('renders nothing when member is null', () => {
    render(MemberDrawer, { props: { member: null, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).not.toContain('class="drawer"');
  });

  it('renders drawer with member name in header', () => {
    render(MemberDrawer, { props: { member: baseMember, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).toContain('John Smith');
  });

  it('shows masked idNumber in view mode', () => {
    render(MemberDrawer, { props: { member: baseMember, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).toContain('****4829');
  });

  it('shows Blacklisted badge when member is blacklisted', () => {
    const blacklistedMember = { ...baseMember, blacklisted: true };
    render(MemberDrawer, { props: { member: blacklistedMember, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).toContain('Blacklisted');
  });

  it('shows risk flag label in banner', () => {
    const riskyMember = { ...baseMember, riskFlags: ['Chargeback Risk'] };
    render(MemberDrawer, { props: { member: riskyMember, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).toContain('Chargeback Risk');
  });

  it('shows member tier and status in detail grid', () => {
    render(MemberDrawer, { props: { member: baseMember, onClose: () => {}, onRefresh: () => {} } });
    const html = document.body.innerHTML;
    expect(html).toContain('Premium');
    expect(html).toContain('Active');
  });

  it('shows Edit Profile button for admin with member:write', () => {
    render(MemberDrawer, { props: { member: baseMember, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).toContain('Edit Profile');
  });

  it('shows ID Number label in detail grid', () => {
    render(MemberDrawer, { props: { member: baseMember, onClose: () => {}, onRefresh: () => {} } });
    expect(document.body.innerHTML).toContain('ID Number');
  });
});
