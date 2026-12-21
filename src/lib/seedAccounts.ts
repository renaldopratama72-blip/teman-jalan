import type { User } from '../types'

/** Akun bawaan — bisa langsung masuk di HP mana pun. Hanya hash yang disimpan, bukan kata sandi. */
export const SEED_ACCOUNTS: User[] = [
  {
    username: 'renaldo',
    name: 'Renaldo',
    salt: '80aa48adc62d0b503d689132c65c5bdb',
    hash: 'e0808b89c0b4f57ecb8be2a2d6f3f8b8e0afc75b4374d90d0e2ad4cec7575857',
    createdAt: '2026-12-21T00:00:00.000Z'
  },
  {
    username: 'fauzan',
    name: 'Fauzan',
    salt: '6df612224986c48d9b165face794dbe6',
    hash: '0b8005842c070b77697d210849df3e1044e5dbc82684ad913653b18b2d969ea5',
    createdAt: '2026-12-21T00:00:00.000Z'
  }
]
