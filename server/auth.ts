import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, getSiteSettingsFromDb } from './db.ts';

export type AdminRole =
  | 'owner'
  | 'administrator'
  | 'marketing_manager'
  | 'order_manager'
  | 'read_only';

export const ALL_ADMIN_ROLES: AdminRole[] = [
  'owner',
  'administrator',
  'marketing_manager',
  'order_manager',
  'read_only',
];

let runtimeSessionSecret =
  process.env.SESSION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

// Simple sliding-window login rate limiter
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function recordAudit(actor: string, action: string, target: string, details: string) {
  db.prepare(
    `INSERT INTO audit_logs (id, actor, action, target, details, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(crypto.randomUUID(), actor, action, target, details, new Date().toISOString());
}

export function getAllowlistedEmails(): string[] {
  const envRaw = process.env.ADMIN_ALLOWLIST_EMAILS || '';
  const envList = envRaw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const settings = getSiteSettingsFromDb();
  const settingsList = Array.isArray(settings.allowlistEmails)
    ? settings.allowlistEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
    : [];
  return Array.from(new Set([...envList, ...settingsList]));
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function syncLegacyCredentialToAdminUsers() {
  const count = (db.prepare(`SELECT COUNT(*) as c FROM admin_users`).get() as { c: number }).c;
  if (count > 0) return;

  const legacy = db
    .prepare(`SELECT id, email, password_hash, salt, created_at FROM admin_credentials LIMIT 1`)
    .get() as
    | { id: string; email: string; password_hash: string; salt: string; created_at: string }
    | undefined;

  if (legacy) {
    db.prepare(
      `INSERT OR IGNORE INTO admin_users (id, email, name, role, password_hash, salt, is_active, created_at)
       VALUES (?, ?, ?, 'owner', ?, ?, 1, ?)`,
    ).run(legacy.id, legacy.email.toLowerCase(), 'Primary Owner', legacy.password_hash, legacy.salt, legacy.created_at);
  }
}

export function getAuthStatus() {
  syncLegacyCredentialToAdminUsers();
  const envPasscodeSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const storedUser = db
    .prepare(`SELECT id, email, role FROM admin_users WHERE is_active = 1 ORDER BY created_at ASC LIMIT 1`)
    .get() as { id: string; email: string; role: AdminRole } | undefined;
  const allowlist = getAllowlistedEmails();
  return {
    needsInitialSetup: !envPasscodeSet && !storedUser,
    envPasscodeActive: envPasscodeSet,
    allowlistConfigured: allowlist.length > 0,
    googleSignInEnabled: Boolean(process.env.GOOGLE_CLIENT_ID),
    configuredAdminEmail: storedUser?.email || allowlist[0] || null,
  };
}

export function signSessionToken(email: string, role: AdminRole = 'owner'): { token: string; expiresAt: string } {
  const settings = getSiteSettingsFromDb();
  const ttlMinutes = Math.max(15, Math.min(1440, Number(settings.sessionTimeoutMinutes || 720)));
  const exp = Date.now() + ttlMinutes * 60 * 1000;
  const payload = Buffer.from(JSON.stringify({ email, role, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', runtimeSessionSecret).update(payload).digest('base64url');
  return {
    token: `${payload}.${sig}`,
    expiresAt: new Date(exp).toISOString(),
  };
}

export function verifySessionToken(token: string): { email: string; role: AdminRole } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', runtimeSessionSecret)
      .update(payload)
      .digest('base64url');
    if (!safeEqualStrings(sig, expectedSig)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      email: string;
      role: string;
      exp: number;
    };
    if (!decoded.exp || decoded.exp < Date.now()) return null;
    const role = (decoded.role === 'admin' ? 'owner' : decoded.role) as AdminRole;
    if (!ALL_ADMIN_ROLES.includes(role)) return null;
    return { email: decoded.email, role };
  } catch {
    return null;
  }
}

export function rotateSessionSecret(actor: string) {
  runtimeSessionSecret = crypto.randomBytes(32).toString('hex');
  recordAudit(actor, 'SESSION_SECRET_ROTATED', 'auth', 'Invalidated all prior admin sessions');
  return { rotated: true, rotatedAt: new Date().toISOString() };
}

export function setupInitialAdmin(
  email: string,
  passcode: string,
): { token: string; expiresAt: string; email: string; role: AdminRole } {
  const status = getAuthStatus();
  if (!status.needsInitialSetup) {
    throw new Error('Admin account is already configured.');
  }
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid admin email address.');
  }
  if (!passcode || passcode.length < 8) {
    throw new Error('Admin passcode must be at least 8 characters.');
  }
  const allowlist = getAllowlistedEmails();
  if (allowlist.length > 0 && !allowlist.includes(cleanEmail)) {
    throw new Error('Email is not in the configured admin allowlist.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(passcode, salt);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  db.prepare(
    `INSERT INTO admin_credentials (id, email, password_hash, salt, created_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(id, cleanEmail, passwordHash, salt, now);

  db.prepare(
    `INSERT INTO admin_users (id, email, name, role, password_hash, salt, is_active, last_login_at, created_at)
     VALUES (?, ?, 'Primary Owner', 'owner', ?, ?, 1, ?, ?)`,
  ).run(id, cleanEmail, passwordHash, salt, now, now);

  recordAudit(cleanEmail, 'ADMIN_INITIAL_CLAIM', 'admin_users', 'Initial owner credentials configured');
  const session = signSessionToken(cleanEmail, 'owner');
  return { ...session, email: cleanEmail, role: 'owner' };
}

export function authenticateAdmin(
  ip: string,
  email: string,
  passcode: string,
): { token: string; expiresAt: string; email: string; role: AdminRole } {
  syncLegacyCredentialToAdminUsers();
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (entry && entry.resetAt > now && entry.count >= 10) {
    throw new Error('Too many login attempts. Please try again in a few minutes.');
  }

  const bumpFailure = () => {
    const cur = loginAttempts.get(ip);
    if (!cur || cur.resetAt <= now) {
      loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    } else {
      cur.count += 1;
    }
  };

  const cleanEmail = (email || '').trim().toLowerCase();
  const allowlist = getAllowlistedEmails();
  if (allowlist.length > 0 && cleanEmail && !allowlist.includes(cleanEmail)) {
    bumpFailure();
    recordAudit(cleanEmail || 'unknown', 'ADMIN_LOGIN_DENIED', 'auth', 'Email not in allowlist');
    throw new Error('Unauthorized admin account.');
  }

  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode && safeEqualStrings(passcode || '', envPasscode)) {
    const actor = cleanEmail || allowlist[0] || 'owner@paanagam.cafe';
    const userRow = db
      .prepare(`SELECT role, is_active FROM admin_users WHERE email = ?`)
      .get(actor) as { role: AdminRole; is_active: number } | undefined;
    if (userRow && !userRow.is_active) {
      throw new Error('This admin account has been deactivated.');
    }
    const role: AdminRole = userRow?.role || 'owner';
    if (userRow) {
      db.prepare(`UPDATE admin_users SET last_login_at = ? WHERE email = ?`).run(
        new Date().toISOString(),
        actor,
      );
    }
    loginAttempts.delete(ip);
    recordAudit(actor, 'ADMIN_LOGIN', 'auth', `Signed in with environment passcode (${role})`);
    return { ...signSessionToken(actor, role), email: actor, role };
  }

  const user = cleanEmail
    ? (db
        .prepare(`SELECT id, email, role, password_hash, salt, is_active FROM admin_users WHERE email = ?`)
        .get(cleanEmail) as
        | { id: string; email: string; role: AdminRole; password_hash: string; salt: string; is_active: number }
        | undefined)
    : (db
        .prepare(`SELECT id, email, role, password_hash, salt, is_active FROM admin_users WHERE is_active = 1 ORDER BY created_at ASC LIMIT 1`)
        .get() as
        | { id: string; email: string; role: AdminRole; password_hash: string; salt: string; is_active: number }
        | undefined);

  if (!user) {
    const anyUsers = (db.prepare(`SELECT COUNT(*) as c FROM admin_users`).get() as { c: number }).c;
    if (anyUsers === 0 && !envPasscode) {
      throw new Error('Initial admin setup required before login.');
    }
    bumpFailure();
    recordAudit(cleanEmail || 'unknown', 'ADMIN_LOGIN_FAILED', 'auth', 'Unknown admin account');
    throw new Error('Invalid admin credentials.');
  }

  if (!user.is_active) {
    throw new Error('This admin account is deactivated.');
  }

  if (!user.password_hash || !user.salt) {
    bumpFailure();
    throw new Error('Passcode login not set for this user. Use Google Sign-In or ask Owner to set a passcode.');
  }

  const candidateHash = hashPassword(passcode || '', user.salt);
  if (!safeEqualStrings(candidateHash, user.password_hash)) {
    bumpFailure();
    recordAudit(user.email, 'ADMIN_LOGIN_FAILED', 'auth', 'Invalid password');
    throw new Error('Invalid admin credentials.');
  }

  db.prepare(`UPDATE admin_users SET last_login_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    user.id,
  );
  loginAttempts.delete(ip);
  recordAudit(user.email, 'ADMIN_LOGIN', 'auth', `Admin signed in (${user.role})`);
  return { ...signSessionToken(user.email, user.role), email: user.email, role: user.role };
}

export async function authenticateGoogleIdToken(
  ip: string,
  idToken: string,
): Promise<{ token: string; expiresAt: string; email: string; role: AdminRole }> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error('Google Sign-In requires GOOGLE_CLIENT_ID configured on the server.');
  }
  if (!idToken) {
    throw new Error('Missing Google ID token.');
  }
  const verifyRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
  );
  if (!verifyRes.ok) {
    throw new Error('Invalid Google ID token.');
  }
  const info = (await verifyRes.json()) as {
    email?: string;
    email_verified?: string;
    aud?: string;
    name?: string;
  };
  if (info.aud !== clientId || info.email_verified !== 'true' || !info.email) {
    throw new Error('Google token verification failed audience or verified-email check.');
  }
  const cleanEmail = info.email.trim().toLowerCase();
  const allowlist = getAllowlistedEmails();
  const user = db
    .prepare(`SELECT id, role, is_active FROM admin_users WHERE email = ?`)
    .get(cleanEmail) as { id: string; role: AdminRole; is_active: number } | undefined;

  if (!user && !allowlist.includes(cleanEmail)) {
    recordAudit(cleanEmail, 'GOOGLE_LOGIN_DENIED', 'auth', 'Google account not allowlisted');
    throw new Error('Google account is not authorized for Paanagam Admin.');
  }
  if (user && !user.is_active) {
    throw new Error('Admin account is deactivated.');
  }

  const role: AdminRole = user?.role || 'administrator';
  if (user) {
    db.prepare(`UPDATE admin_users SET last_login_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      user.id,
    );
  }
  loginAttempts.delete(ip);
  recordAudit(cleanEmail, 'GOOGLE_ADMIN_LOGIN', 'auth', `Signed in via Google (${role})`);
  return { ...signSessionToken(cleanEmail, role), email: cleanEmail, role };
}

export function listAdminUsers() {
  syncLegacyCredentialToAdminUsers();
  const rows = db
    .prepare(`SELECT id, email, name, role, is_active, last_login_at, created_at FROM admin_users ORDER BY created_at ASC`)
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    email: String(r.email),
    name: String(r.name || ''),
    role: String(r.role) as AdminRole,
    isActive: Boolean(r.is_active),
    lastLoginAt: r.last_login_at ? String(r.last_login_at) : null,
    createdAt: String(r.created_at),
  }));
}

export function upsertAdminUser(
  actor: string,
  input: { email: string; name?: string; role: AdminRole; passcode?: string },
) {
  const cleanEmail = (input.email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Valid email is required.');
  }
  if (!ALL_ADMIN_ROLES.includes(input.role)) {
    throw new Error('Invalid admin role.');
  }
  const existing = db
    .prepare(`SELECT id FROM admin_users WHERE email = ?`)
    .get(cleanEmail) as { id: string } | undefined;
  const now = new Date().toISOString();

  if (existing) {
    db.prepare(`UPDATE admin_users SET name = COALESCE(?, name), role = ?, is_active = 1 WHERE id = ?`).run(
      input.name || null,
      input.role,
      existing.id,
    );
    if (input.passcode && input.passcode.length >= 8) {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPassword(input.passcode, salt);
      db.prepare(`UPDATE admin_users SET password_hash = ?, salt = ? WHERE id = ?`).run(
        hash,
        salt,
        existing.id,
      );
    }
    recordAudit(actor, 'ADMIN_USER_UPDATED', cleanEmail, `Role set to ${input.role}`);
    return { id: existing.id, email: cleanEmail, role: input.role };
  }

  if (!input.passcode || input.passcode.length < 8) {
    throw new Error('Passcode of at least 8 characters is required for new local admin users.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(input.passcode, salt);
  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO admin_users (id, email, name, role, password_hash, salt, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
  ).run(id, cleanEmail, input.name || cleanEmail.split('@')[0], input.role, hash, salt, now);

  recordAudit(actor, 'ADMIN_USER_CREATED', cleanEmail, `Created ${input.role} user`);
  return { id, email: cleanEmail, role: input.role };
}

export function updateAdminUser(
  actor: string,
  id: string,
  patch: { role?: AdminRole; isActive?: boolean; name?: string },
) {
  const existing = db
    .prepare(`SELECT id, email, role FROM admin_users WHERE id = ?`)
    .get(id) as { id: string; email: string; role: AdminRole } | undefined;
  if (!existing) {
    throw new Error('Admin user not found.');
  }
  if (patch.role && !ALL_ADMIN_ROLES.includes(patch.role)) {
    throw new Error('Invalid role specified.');
  }
  db.prepare(
    `UPDATE admin_users SET
      role = COALESCE(?, role),
      is_active = COALESCE(?, is_active),
      name = COALESCE(?, name)
     WHERE id = ?`,
  ).run(
    patch.role ?? null,
    patch.isActive !== undefined ? (patch.isActive ? 1 : 0) : null,
    patch.name ?? null,
    id,
  );
  recordAudit(
    actor,
    'ADMIN_USER_MODIFIED',
    existing.email,
    JSON.stringify({ role: patch.role, isActive: patch.isActive }),
  );
  return { updated: true };
}

export function rotateAdminPasscode(actor: string, email: string, newPasscode: string) {
  if (!newPasscode || newPasscode.length < 8) {
    throw new Error('New passcode must be at least 8 characters.');
  }
  const cleanEmail = email.trim().toLowerCase();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(newPasscode, salt);

  const user = db.prepare(`SELECT id FROM admin_users WHERE email = ?`).get(cleanEmail) as
    | { id: string }
    | undefined;
  if (!user) {
    throw new Error('Admin user not found.');
  }
  db.prepare(`UPDATE admin_users SET password_hash = ?, salt = ? WHERE id = ?`).run(hash, salt, user.id);
  db.prepare(`UPDATE admin_credentials SET password_hash = ?, salt = ? WHERE email = ?`).run(
    hash,
    salt,
    cleanEmail,
  );
  recordAudit(actor, 'PASSCODE_ROTATED', cleanEmail, 'Rotated admin passcode');
  return { rotated: true };
}

export interface AdminRequest extends Request {
  adminUser?: { email: string; role: AdminRole };
}

export function requireAdmin(req: AdminRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const verified = verifySessionToken(token);
  if (!verified) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  req.adminUser = verified;
  next();
}

export function requireRole(allowedRoles: AdminRole[]) {
  return (req: AdminRequest, res: Response, next: NextFunction) => {
    if (!req.adminUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.adminUser.role)) {
      res.status(403).json({
        error: `Insufficient permissions. Role "${req.adminUser.role}" cannot perform this action.`,
      });
      return;
    }
    next();
  };
}
