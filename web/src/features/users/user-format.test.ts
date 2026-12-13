import { describe, expect, it } from 'vitest'
import { FDeviceName, FUserName } from './user-format'

const VWebkit = 'AppleWebKit/537.36 (KHTML, like Gecko)'

describe('user format', () => {
  it.each([
    [`Mozilla/5.0 (X11; Linux x86_64) ${VWebkit} Chrome/140.0 Safari/537.36`, 'Chrome no Linux'],
    [
      `Mozilla/5.0 (Windows NT 10.0) ${VWebkit} Chrome/140.0 Safari/537.36 Edg/140.0`,
      'Edge no Windows',
    ],
    [`Mozilla/5.0 (Linux; Android 16) ${VWebkit} Chrome/140.0 Mobile`, 'Chrome no Android'],
    [
      `Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) ${VWebkit} Version/19 Safari/604`,
      'Safari no iPhone',
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 15.0) Gecko/20100101 Firefox/140.0',
      'Firefox no macOS',
    ],
    ['curl/8.0', 'Dispositivo desconhecido'],
    [null, 'Dispositivo desconhecido'],
  ])('names the device of %s', (VUserAgent, VExpected) => {
    expect(FDeviceName(VUserAgent)).toBe(VExpected)
  })

  it('shows "Sem nome" for an empty name', () => {
    expect(FUserName(' ')).toBe('Sem nome')
    expect(FUserName('Ana')).toBe('Ana')
  })
})
