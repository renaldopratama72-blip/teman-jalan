import type { User } from '../types'

/** Akun bawaan — bisa langsung masuk di HP mana pun. Hanya hash yang disimpan, bukan kata sandi. */
export const SEED_ACCOUNTS: User[] = [
  {
    username: 'renaldo',
    name: 'Renaldo',
    salt: '8d1da2bf24afcf9e8052488c361e6861',
    hash: '6f8b8970c3785a44b888b045b461921bd09408659421a3ea0ccb8ef11a0caa59',
    createdAt: '2026-12-21T00:00:00.000Z'
  },
  {
    username: 'fauzan',
    name: 'Fauzan',
    salt: 'a72769ded2b21d19f59cf78358ca77b4',
    hash: 'a3f32b193c6e78f199b9b170d452d62c33ff881bafd463192f3dd34580ab596a',
    createdAt: '2026-12-21T00:00:00.000Z'
  }
]
