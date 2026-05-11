export type PublicUser = {
  id: number;
  username: string;
  display_name: string;
  avatar_url?: string | null;
};

export type ChatRow = {
  id: string;
  title: string;
  is_group: boolean;
  is_saved?: boolean;
  avatar_url?: string | null;
  created_at: string;
  created_by: number | null;
  members_count?: number;
};

export type Msg = {
  message_id: string;
  user_id: number;
  body: string;
  mentions: string[];
  created_at: string | null;
};

export type Friendship = {
  id: number;
  from_user: PublicUser;
  to_user: PublicUser;
  status: "pending" | "accepted";
  created_at: string;
};

export type FriendEntry = {
  friendship_id: number;
  user: PublicUser;
  created_at: string;
};

export type Membership = {
  id: number;
  user: PublicUser;
  role: "owner" | "admin" | "member";
  joined_at: string;
};

export type Paginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};
