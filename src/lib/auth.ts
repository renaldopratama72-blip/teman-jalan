import { emptyTrip, type User } from '../types'
import { db } from './db'
import { nowIso, uid } from './id'
import { SEED_ACCOUNTS } from './seedAccounts'
import { sha256hex } from './sha256'

export function hashPassword(password: string, salt: string) {
  let h = `${salt}:${password}`
  for (let i = 0; i < 2000; i++) h = sha256hex(h + salt)
  return h
}

export const normUsername = (u: string) => u.trim().toLowerCase()

export async function register(name: string, username: string, password: string): Promise<User> {
  const u = normUsername(username)
  if (!name.trim()) throw new Error('Nama wajib diisi')
  if (!/^[a-z0-9_.]{3,20}$/.test(u)) throw new Error('Username 3–20 karakter: huruf kecil, angka, titik, atau _')
  if (password.length < 6) throw new Error('Kata sandi minimal 6 karakter')
  if ((await db.getUser(u)) || SEED_ACCOUNTS.some((a) => a.username === u)) throw new Error('Username sudah dipakai')
  const salt = uid(16)
  const user: User = { username: u, name: name.trim(), salt, hash: hashPassword(password, salt), createdAt: nowIso() }
  await db.putUser(user)
  return user
}

/** Buat perjalanan kosong hanya kalau belum ada: data lama di HP tidak boleh tertimpa. */
export async function ensureTrip(username: string) {
  if (!(await db.getTrip(username))) await db.putTrip(username, emptyTrip())
}

export async function login(username: string, password: string): Promise<User> {
  const u = normUsername(username)
  const local = await db.getUser(u)
  // Untuk akun bawaan, sandi yang berlaku selalu yang ada di aplikasi (sandi lama di HP ikut diganti).
  const seed = SEED_ACCOUNTS.find((a) => a.username === u)
  const user = seed ?? local
  if (!user || user.hash !== hashPassword(password, user.salt)) throw new Error('Username atau kata sandi salah')
  if (!local) {
    await db.putUser(user)
    await ensureTrip(u)
  } else if (seed && (local.hash !== seed.hash || local.salt !== seed.salt)) {
    await db.putUser({ ...local, salt: seed.salt, hash: seed.hash })
  }
  return user
}

/** Masuk berhasil di server tapi belum/beda di HP ini: simpan sandi untuk masuk offline berikutnya. */
export async function adoptRemote(username: string, password: string, name?: string): Promise<User> {
  const u = normUsername(username)
  const local = await db.getUser(u)
  const salt = uid(16)
  const user: User = {
    username: u,
    name: local?.name ?? name ?? SEED_ACCOUNTS.find((a) => a.username === u)?.name ?? u,
    salt,
    hash: hashPassword(password, salt),
    createdAt: local?.createdAt ?? nowIso(),
  }
  await db.putUser(user)
  await ensureTrip(u)
  return user
}
