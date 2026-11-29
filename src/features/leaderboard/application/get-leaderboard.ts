export const LEADERBOARD_PAGE_SIZE = 50;

export type LeaderboardEntry = {
  position: number;
  rank: number;
  name: string;
  streak: number;
  pagesRead: number;
  locationsRead: number;
  isCurrentUser: boolean;
};

export type Leaderboard = {
  entries: LeaderboardEntry[];
  currentUser: LeaderboardEntry;
  totalReaders: number;
  page: number;
  totalPages: number;
};

export interface LeaderboardRepository {
  getLeaderboard(
    viewerId: string,
    page: number,
    now: Date,
  ): Promise<Leaderboard>;
}

export class GetLeaderboard {
  constructor(private readonly repository: LeaderboardRepository) {}

  execute(viewerId: string, page: number, now = new Date()) {
    return this.repository.getLeaderboard(viewerId, page, now);
  }
}
