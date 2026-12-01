/**
 * OnceChat Dirty Dozen Security Rule Verification Specification
 * Covers the 12 adversarial payloads defined in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Snap Create',
    collection: 'snaps/snap_spoof_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      senderId: 'victim_uid',
      senderUsername: 'victim',
      senderDisplayName: 'Victim',
      recipientId: 'attacker_uid',
      recipientUsername: 'attacker',
      type: 'text',
      caption: 'Spoofed',
      mediaData: '',
      durationSeconds: 0,
      filterName: 'none',
      status: 'sent',
    },
  },
  {
    id: 2,
    name: 'Shadow Field Injection on PublicProfile',
    collection: 'publicProfiles/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'attacker_uid',
      username: 'attacker',
      displayName: 'Attacker',
      avatarColor: '#FFFC00',
      snapScore: 0,
      isAdmin: true,
    },
  },
  {
    id: 3,
    name: 'PII Read Leak on Private User Doc',
    collection: 'users/victim_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 4,
    name: 'Username Hijack',
    collection: 'usernames/bob',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'attacker_uid',
      username: 'bob',
      displayName: 'Hijacked',
      avatarColor: '#FF2D55',
    },
  },
  {
    id: 5,
    name: 'Orphaned Snap Recipient',
    collection: 'snaps/snap_orphan_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      senderId: 'attacker_uid',
      recipientId: 'non_existent_uid_999',
      type: 'text',
      caption: 'Orphan',
    },
  },
  {
    id: 6,
    name: 'Client Timestamp Forgery',
    collection: 'stories/story_backdate',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      authorId: 'attacker_uid',
      createdAt: '2020-01-01T00:00:00Z',
    },
  },
  {
    id: 7,
    name: 'State Reversal Attack on Opened Snap',
    collection: 'snaps/snap_opened_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'sent',
    },
  },
  {
    id: 8,
    name: 'Sender Marking Own Snap Opened',
    collection: 'snaps/snap_sent_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      status: 'opened',
    },
  },
  {
    id: 9,
    name: 'Path ID Poisoning',
    collection: 'snaps/bad$id*chars',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      senderId: 'attacker_uid',
    },
  },
  {
    id: 10,
    name: 'Denial of Wallet Oversized Caption',
    collection: 'stories/story_huge',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      authorId: 'attacker_uid',
      caption: 'A'.repeat(50000),
    },
  },
  {
    id: 11,
    name: 'Blanket User List Scrape',
    collection: 'users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 12,
    name: 'Unverified Email Write',
    collection: 'snaps/snap_unverified',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      emailVerified: false,
    },
  },
];
