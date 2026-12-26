const STORAGE_KEY = "friends";
const CHANGE_EVENT = "friends:change";
const HOME_EVENT = "friends:home";

export interface SavedFriend {
  born: number;
  /** What it stands on, like a section of the landing page. */
  ground: string;
  /** When a baby is grown up. */
  grown: number;
  level: number;
  /** From the middle of the ground, so another window size keeps the place. */
  x: number;
  y: number;
}

type SavedPages = Record<string, SavedFriend[]>;

export function loadFriends(path: string): SavedFriend[] {
  return load()[path] ?? [];
}

export function saveFriends(path: string, friends: SavedFriend[]) {
  const pages = load();
  if (friends.length > 0) pages[path] = friends;
  else delete pages[path];
  store(pages);
}

/** How many friends live on all pages of this visit. */
export function countFriends(): number {
  return Object.values(load()).reduce((sum, { length }) => sum + length, 0);
}

export function sendFriendsHome() {
  store({});
  document.dispatchEvent(new Event(HOME_EVENT));
}

export function onFriendsSentHome(callback: () => void) {
  document.addEventListener(HOME_EVENT, callback);
}

export function onFriendsChange(callback: () => void) {
  document.addEventListener(CHANGE_EVENT, callback);
}

function load(): SavedPages {
  try {
    return JSON.parse(
      sessionStorage.getItem(STORAGE_KEY) ?? "{}"
    ) as SavedPages;
  } catch {
    return {};
  }
}

function store(pages: SavedPages) {
  const saved = JSON.stringify(pages);
  if (saved === sessionStorage.getItem(STORAGE_KEY)) return;
  sessionStorage.setItem(STORAGE_KEY, saved);
  document.dispatchEvent(new Event(CHANGE_EVENT));
}
