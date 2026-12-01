export interface UserAccount {
  uid: string;
  username: string;
  role?: 'user' | 'admin';
}

export interface FriendContact {
  uid: string;
  username: string;
}

export interface AdminUserRow {
  uid: string;
  username: string;
  createdAt: number;
  sentCount: number;
  receivedCount: number;
}

export interface SnapDoc {
  id: string;
  senderId: string;
  senderUsername: string;
  recipientId: string;
  recipientUsername: string;
  type: 'photo' | 'text';
  caption: string;
  mediaData: string;
  durationSeconds: number;
  status: 'sent' | 'opened';
  createdAt: number;
  openedAt?: number;
}
