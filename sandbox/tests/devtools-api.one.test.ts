import { expect, open, test } from 'one/test'

test('actions use the current step and unregister on unmount', async () => {
  const app = await open('/devtools-api')
  const count = app.getByTestId('api-count')
  const run = app.getByRole('button', { name: 'Run increment' })

  await run.tap()
  await app.clock.settle()
  await expect(count).toHaveText('Count 1')
  if (await app.getByTestId('live-tweaks-unavailable').count()) {
    await expect(app.getByRole('button', { name: 'Set step to 2' })).toHaveCount(0)
    await run.tap()
    await app.clock.settle()
    await expect(count).toHaveText('Count 2')
  } else {
    await app.getByRole('button', { name: 'Set step to 2' }).tap()
    await run.tap()
    await app.clock.settle()
    await expect(count).toHaveText('Count 3')
    await app.getByRole('button', { name: 'Revert step' }).tap()
    await run.tap()
    await app.clock.settle()
    await expect(count).toHaveText('Count 4')
  }

  await app.getByRole('button', { name: 'Unmount counter' }).tap()
  await run.tap()
  await app.clock.settle()
  await expect(app.getByTestId('api-status')).toHaveText('failed')
})
