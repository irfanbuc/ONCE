export interface UserAccount {
  uid: string;
  username: string;
}

export interface FriendContact {
  uid: string;
  username: string;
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
