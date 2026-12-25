import { AuthProviderKind, Board, Folder, UserAccount, generateJoinCode, uid } from '../types';
import { dbStore } from './indexedDb';
import { STARTER_TEMPLATES, createWelcomeBoard } from '../utils/templates';
import { getSupabaseClient } from '../services/realtimeCollab';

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
  let savedId: string | null = null;
  try {
    savedId = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
  if (!savedId) return null;
  const user = await dbStore.getUserById(savedId);
  return user ?? null;
}

export function persistSession(userId: string, rememberMe: boolean): void {
  try {
    if (rememberMe) {
      localStorage.setItem(SESSION_KEY, userId);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, userId);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore storage restriction
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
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
  picture?: string;
  rememberMe: boolean;
}): Promise<UserAccount> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (params.provider === 'email') {
    if (!params.password || params.password.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }
    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: {
          data: {
            full_name: params.name.trim() || cleanEmail.split('@')[0] || 'AtlasBoard User',
          },
        },
      });
      if (error) {
        throw new Error(error.message);
      }
      if (!data.session) {
        throw new Error('Account created! Please check your email inbox to confirm your address, then log in.');
      }
      const now = Date.now();
      const cloudId = data.user?.id || uid();
      const existingByEmail = await findUserByEmail(cleanEmail);
      const user: UserAccount = {
        id: existingByEmail?.id ?? cloudId,
        email: cleanEmail,
        name: params.name.trim() || existingByEmail?.name || cleanEmail.split('@')[0] || 'AtlasBoard User',
        provider: 'email',
        workspaceName: existingByEmail?.workspaceName || 'Personal Workspace',
        plan: 'Free',
        avatarColor: existingByEmail?.avatarColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
        createdAt: existingByEmail?.createdAt ?? now,
        lastLoginAt: now,
      };
      await dbStore.saveUser(user);
      persistSession(user.id, params.rememberMe);
      return user;
    }
  }

  const existing = await findUserByEmail(cleanEmail);
  if (existing) {
    throw new Error('An account with this email already exists. Please log in.');
  }
  const now = Date.now();
  const salt = uid();
  const passwordHash = params.password ? await hashPassword(params.password, salt) : undefined;

  const user: UserAccount = {
    id: uid(),
    email: cleanEmail,
    name: params.name.trim() || cleanEmail.split('@')[0] || 'Workspace User',
    provider: params.provider,
    picture: params.picture,
    passwordHash,
    passwordSalt: params.password ? salt : undefined,
    workspaceName: 'Personal Workspace',
    plan: 'Free',
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    createdAt: now,
    lastLoginAt: now,
  };

  await dbStore.saveUser(user);
  persistSession(user.id, params.rememberMe);
  return user;
}

export async function loginWithPassword(params: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<UserAccount> {
  const cleanEmail = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (!params.password) {
    throw new Error('Please enter your password.');
  }

  const client = getSupabaseClient();
  if (client) {
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password: params.password,
    });
    if (error) {
      throw new Error(error.message);
    }
    const now = Date.now();
    const existing = await findUserByEmail(cleanEmail);
    const metaName =
      (data.user?.user_metadata?.full_name as string | undefined) ||
      (data.user?.user_metadata?.name as string | undefined);
    const user: UserAccount = {
      id: existing?.id ?? data.user?.id ?? uid(),
      email: cleanEmail,
      name: metaName?.trim() || existing?.name || cleanEmail.split('@')[0] || 'AtlasBoard User',
      provider: 'email',
      workspaceName: existing?.workspaceName || 'Personal Workspace',
      plan: 'Free',
      avatarColor: existing?.avatarColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      createdAt: existing?.createdAt ?? now,
      lastLoginAt: now,
    };
    await dbStore.saveUser(user);
    persistSession(user.id, params.rememberMe);
    return user;
  }

  const user = await findUserByEmail(cleanEmail);
  if (!user) {
    throw new Error('No account found for this email ID on this browser. Switch to Sign Up to create one.');
  }
  if (!user.passwordHash || !user.passwordSalt) {
    throw new Error(`This account uses ${user.provider} sign-in.`);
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
  picture?: string;
  rememberMe: boolean;
}): Promise<UserAccount> {
  const defaultEmail =
    params.email?.trim().toLowerCase() || `user-${uid().slice(0, 8)}@atlasboard.app`;

  const existing = await findUserByEmail(defaultEmail);
  if (existing) {
    const updated: UserAccount = {
      ...existing,
      name: params.name?.trim() || existing.name,
      picture: params.picture || existing.picture,
      lastLoginAt: Date.now(),
    };
    await dbStore.saveUser(updated);
    persistSession(updated.id, params.rememberMe);
    return updated;
  }

  const inferredName =
    params.name?.trim() ||
    defaultEmail
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) ||
    'AtlasBoard User';

  return registerUser({
    email: defaultEmail,
    name: inferredName,
    provider: params.provider,
    picture: params.picture,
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

  // Seed System Architecture (1) and App Roadmap (3) starter documents
  for (let i = 0; i < 2; i++) {
    const spec = STARTER_TEMPLATES[i === 0 ? 1 : 3];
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
