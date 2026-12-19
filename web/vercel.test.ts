import { expect, it } from 'vitest'
import VConfig from './vercel.json'

it.each(['/home', '/auth/login', '/auth/reset-password'])(
  'serves the app shell for direct access to %s on Vercel',
  (VPath) => {
    const VRewrite = VConfig.rewrites.find(({ source }) => new RegExp(`^${source}$`).test(VPath))
    expect(VRewrite?.destination).toBe('/index.html')
  },
)
