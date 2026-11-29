import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'

import { apiRequest } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { EmailVerificationPendingPage } from './AuthPages'

vi.mock('../auth/AuthContext', () => ({ useAuth: vi.fn() }))
vi.mock('../api/client', () => ({ apiRequest: vi.fn() }))
vi.mock('../seo/Seo', () => ({ Seo: () => null }))

it('keeps the email field available while typing and sends the full address', async () => {
  vi.mocked(useAuth).mockReturnValue({ user: null } as ReturnType<typeof useAuth>)
  vi.mocked(apiRequest).mockResolvedValue({ data: { message: 'Đã tiếp nhận' } })
  let renderer!: ReactTestRenderer

  await act(async () => {
    renderer = create(
      <MemoryRouter initialEntries={['/xac-minh-email?returnTo=%2Fdat-lich']}>
        <EmailVerificationPendingPage />
      </MemoryRouter>,
    )
  })

  for (const value of ['a', 'ab', 'ab@example.test']) {
    await act(async () => {
      renderer.root.findByProps({ type: 'email' }).props.onChange({ target: { value } })
    })
    expect(renderer.root.findByProps({ type: 'email' }).props.value).toBe(value)
  }

  await act(async () => {
    renderer.root.findByType('form').props.onSubmit({ preventDefault: vi.fn() })
  })

  expect(apiRequest).toHaveBeenCalledWith('/auth/email-verification/resend/', {
    method: 'POST',
    body: JSON.stringify({ email: 'ab@example.test', return_to: '/dat-lich' }),
  })
})
