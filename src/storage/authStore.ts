import { AuthProviderKind, Board, Folder, UserAccount, generateJoinCode, uid } from '../types';
import { dbStore } from './indexedDb';
import { STARTER_TEMPLATES, createWelcomeBoard } from '../utils/templates';

const SESSION_KEY = 'atlasboard_session_uid';
const AVATAR_COLORS = ['#FA7811', '#635DFF', '#2888FA', '#10B981', '#B723F6', '#EB5A00'];

async function hashPassword(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getActiveSessionUser(): Promise<UserAccount | null> {
  const savedId = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
  if (!savedId) return null;
  const user = await dbStore.getUserById(savedId);
  return user ?? null;
}

export function persistSession(userId: string, rememberMe: boolean): void {
  if (rememberMe) {
    localStorage.setItem(SESSION_KEY, userId);
    sessionStorage.removeItem(SESSION_KEY);
  } else {
    sessionStorage.setItem(SESSION_KEY, userId);
    localStorage.removeItem(SESSION_KEY);
  }
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
}

export async function findUserByEmail(email: string): Promise<UserAccount | null> {
  const clean = email.trim().toLowerCase();
  const all = await dbStore.getAllUsers();
  return all.find((u) => u.email.toLowerCase() === clean) ?? null;
}

export async function registerUser(params: {
  email: string;
  name: string;
  password?: string;
  provider: AuthProviderKind;
  rememberMe: boolean;
}): Promise<UserAccount> {
  const cleanEmail = params.email.trim().toLowerCase();
  const existing = await findUserByEmail(cleanEmail);
  if (existing) {
    throw new Error('An account with this work email already exists. Please log in.');
  }
  const now = Date.now();
  const salt = uid();
  const passwordHash = params.password ? await hashPassword(params.password, salt) : undefined;

  const user: UserAccount = {
    id: uid(),
    email: cleanEmail,
    name: params.name.trim() || cleanEmail.split('@')[0] || 'Workspace User',
    provider: params.provider,
    passwordHash,
    passwordSalt: params.password ? salt : undefined,
    workspaceName: 'Personal Workspace',
    plan: 'Free',
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    createdAt: now,
    lastLoginAt: now,
  };

  await dbStore.saveUser(user);
  await seedStarterDocumentsForUser(user.id);
  persistSession(user.id, params.rememberMe);
  return user;
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<UserAccount> {
  const user = await findUserByEmail(params.email);
  if (!user) {
    throw new Error('No account found for this work email.');
  }
  if (!user.passwordHash || !user.passwordSalt) {
    throw new Error(`This account uses ${user.provider} sign-in or passwordless email.`);
  }
  const computed = await hashPassword(params.password, user.passwordSalt);
  if (computed !== user.passwordHash) {
    throw new Error('Incorrect password. Please try again.');
  }
  const updated = { ...user, lastLoginAt: Date.now() };
  await dbStore.saveUser(updated);
  persistSession(updated.id, params.rememberMe);
  return updated;
}

export async function loginOrRegisterWithProvider(params: {
  provider: AuthProviderKind;
  email?: string;
  name?: string;
  rememberMe: boolean;
}): Promise<UserAccount> {
  const defaultEmail =
    params.email?.trim().toLowerCase() ||
    (params.provider === 'google'
      ? 'alex.morgan@gmail.com'
      : params.provider === 'microsoft'
        ? 'alex.morgan@outlook.com'
        : params.provider === 'claude'
          ? 'alex.morgan@anthropic.com'
          : params.provider === 'slack'
            ? 'alex.morgan@workspace.slack.com'
            : 'alex.morgan@company-sso.com');

  const existing = await findUserByEmail(defaultEmail);
  if (existing) {
    const updated = { ...existing, lastLoginAt: Date.now() };
    await dbStore.saveUser(updated);
    persistSession(updated.id, params.rememberMe);
    return updated;
  }

  return registerUser({
    email: defaultEmail,
    name:
      params.name ||
      (params.provider === 'email'
        ? defaultEmail.split('@')[0]
        : `Alex Morgan (${params.provider[0].toUpperCase() + params.provider.slice(1)})`),
    provider: params.provider,
    rememberMe: params.rememberMe,
  });
}

export async function seedStarterDocumentsForUser(ownerId: string): Promise<void> {
  const now = Date.now();
  const folderProduct: Folder = {
    id: uid(),
    ownerId,
    name: 'Product & Engineering',
    parentId: null,
    colorHex: '#FA7811',
    createdAt: now,
  };
  const folderPlanning: Folder = {
    id: uid(),
    ownerId,
    name: 'Team Planning',
    parentId: null,
    colorHex: '#635DFF',
    createdAt: now,
  };
  await Promise.all([dbStore.saveFolder(folderProduct), dbStore.saveFolder(folderPlanning)]);

  const welcomeId = uid();
  const welcomeBoard: Board = {
    id: welcomeId,
    ownerId,
    title: 'Welcome Flowchart & Canvas',
    folderId: null,
    starred: true,
    trashed: false,
    shared: false,
    joinCode: generateJoinCode(),
    workspace: 'Personal Workspace',
    viewportX: 0,
    viewportY: 0,
    viewportZoom: 1,
    createdAt: now - 3600_000,
    updatedAt: now - 600_000,
    lastOpenedAt: now - 600_000,
  };
  const welcomePayload = createWelcomeBoard(welcomeId, now);
  await dbStore.saveBoard(welcomeBoard);
  await dbStore.replaceBoardContent(welcomeId, welcomePayload.nodes, welcomePayload.connectors, welcomePayload.strokes);

  // Seed System Architecture and App Roadmap starter documents
  for (let i = 0; i < 2; i++) {
    const spec = STARTER_TEMPLATES[i === 0 ? 0 : 2];
    const bId = uid();
    const b: Board = {
      id: bId,
      ownerId,
      title: spec.name,
      folderId: i === 0 ? folderProduct.id : folderPlanning.id,
      starred: i === 0,
      trashed: false,
      shared: i === 1,
      joinCode: generateJoinCode(),
      workspace: 'Personal Workspace',
      viewportX: 0,
      viewportY: 0,
      viewportZoom: 1,
      createdAt: now - (i + 2) * 3600_000,
      updatedAt: now - (i + 1) * 1800_000,
      lastOpenedAt: now - (i + 1) * 1800_000,
    };
    const payload = spec.build(bId, now);
    await dbStore.saveBoard(b);
    await dbStore.replaceBoardContent(bId, payload.nodes, payload.connectors, payload.strokes);
  }
}
