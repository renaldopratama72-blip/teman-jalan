import type { User } from '../types'
import { db } from './db'
import { nowIso, uid } from './id'
import { sha256hex } from './sha256'

function hash(password: string, salt: string) {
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
  if (await db.getUser(u)) throw new Error('Username sudah dipakai di HP ini')
  const salt = uid(16)
  const user: User = { username: u, name: name.trim(), salt, hash: hash(password, salt), createdAt: nowIso() }
  await db.putUser(user)
  return user
}

export async function login(username: string, password: string): Promise<User> {
  const user = await db.getUser(normUsername(username))
  if (!user || user.hash !== hash(password, user.salt)) throw new Error('Username atau kata sandi salah')
  return user
}
