export interface GiftCatalogItem {
  id: string;
  name: string;
  iconUrl?: string | null;
  tokenPrice: number;
}

export interface Gift {
  id: string;
  roomId: string;
  senderId: string;
  recipientId: string;
  giftId: string;
  amountTokens: number;
  createdAt: string;
}
